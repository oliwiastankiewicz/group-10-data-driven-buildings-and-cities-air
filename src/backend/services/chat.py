"""Conversation orchestration, independent of HTTP and client construction."""

import json
import logging
from math import isfinite
from threading import RLock

import networkx as nx

from ..prompts import build_system_prompt
from ..tools import ToolValidationError, normalize_departure_time

from .urban_analysis import comfortable_hours, suggest_interventions

from .places import json_safe, resolve_place
from .routing import find_destination_routes, find_coolest_path

logger = logging.getLogger(__name__)

MAX_TOOL_ROUNDS = 5
MAX_HISTORY_MESSAGES = 40

VALID_ROLES = {
    "citizen",
    "delivery_driver",
    "urban_planner",
}


# ==================================================
# ROUTING TOOL DEFINITION
# ==================================================

ROUTING_TOOL = {
    "type": "function",
    "function": {
        "name": "find_destination_routes",
        "description": (
            "Find nearby destinations of a requested category "
            "and calculate the coolest and balanced walking routes "
            "from the user's starting location. Use this tool when "
            "a user asks for nearby restaurants, grocery stores, "
            "or schools and wants route recommendations."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "origin_lon": {
                    "type": "number",
                    "description": "Longitude of the starting location.",
                },
                "origin_lat": {
                    "type": "number",
                    "description": "Latitude of the starting location.",
                },
                "category": {
                    "type": "string",
                    "enum": [
                        "restaurant",
                        "grocery",
                        "school",
                    ],
                    "description": "Destination category.",
                },
                "departure_time": {
                    "type": "string",
                    "description": (
                        "Departure time, preferably in HH:MM " "or ISO datetime format."
                    ),
                },
                "top_n": {
                    "type": "integer",
                    "description": "Maximum number of destinations to return.",
                },
            },
            "required": [
                "origin_lon",
                "origin_lat",
                "category",
                "departure_time",
            ],
            "additionalProperties": False,
        },
    },
}

COOLEST_PATH_TOOL = {
    "type": "function",
    "function": {
        "name": "find_coolest_path",
        "description": (
            "Calculate two alternative pedestrian routes between "
            "a starting point and destination at a specified time: "
            "the shortest route and the coolest route. The shortest "
            "route minimises travel time. The coolest route minimises "
            "thermal exposure subject to a maximum detour limit. "
            "The result includes ordered street-by-street steps for "
            "step-by-step route requests. "
            "Use when a user asks for the coolest way to travel "
            "between two known locations. Give each end either as a "
            "place name from the destination dataset or as longitude "
            "and latitude."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "start_name": {
                    "type": "string",
                    "description": "Known place name for the start.",
                },
                "end_name": {
                    "type": "string",
                    "description": "Known place name for the destination.",
                },
                "start_lon": {
                    "type": "number",
                    "description": "Starting longitude.",
                },
                "start_lat": {
                    "type": "number",
                    "description": "Starting latitude.",
                },
                "end_lon": {
                    "type": "number",
                    "description": "Destination longitude.",
                },
                "end_lat": {
                    "type": "number",
                    "description": "Destination latitude.",
                },
                "departure_time": {
                    "type": "string",
                    "description": "Departure time in ISO datetime or HH:MM format.",
                },
                "user_type": {
                    "type": "string",
                    "enum": ["pedestrian"],
                    "description": "Currently supported travel mode.",
                },
            },
            "required": ["departure_time"],
            "additionalProperties": False,
        },
    },
}


COMFORTABLE_HOURS_TOOL = {
    "type": "function",
    "function": {
        "name": "comfortable_hours",
        "description": (
            "Find the most favourable recorded outdoor hours at a "
            "destination using Q1_destination_hourly.csv. Use when "
            "the user asks when to visit a location or spend time outdoors."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "destination_name": {
                    "type": "string",
                    "description": "Name of the destination, if known.",
                },
                "longitude": {
                    "type": "number",
                    "description": "Destination longitude, if no name is given.",
                },
                "latitude": {
                    "type": "number",
                    "description": "Destination latitude, if no name is given.",
                },
                "date": {
                    "type": "string",
                    "description": "Date to analyse, for example 2026-07-08.",
                },
                "top_n": {
                    "type": "integer",
                    "description": "Number of favourable hourly periods to return.",
                },
            },
            "required": [],
            "additionalProperties": False,
        },
    },
}


INTERVENTIONS_TOOL = {
    "type": "function",
    "function": {
        "name": "suggest_interventions",
        "description": (
            "Find the highest-ranked shade opportunity segments "
            "in the study area. Use this tool when an urban planner "
            "asks where trees or shade structures could be added "
            "to improve outdoor thermal comfort."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "top_n": {
                    "type": "integer",
                    "description": ("Number of intervention candidates to return."),
                },
                "objective": {
                    "type": "string",
                    "description": (
                        "Planning objective, such as improving "
                        "outdoor thermal comfort."
                    ),
                },
            },
            "required": [],
            "additionalProperties": False,
        },
    },
}


ALL_TOOLS = [
    ROUTING_TOOL,
    COOLEST_PATH_TOOL,
    COMFORTABLE_HOURS_TOOL,
    INTERVENTIONS_TOOL,
]
TOOL_SCHEMAS = {
    tool["function"]["name"]: tool["function"]["parameters"] for tool in ALL_TOOLS
}


def tool_argument_error(tool_name: str, arguments: dict) -> str | None:
    """Validate model-supplied arguments against the advertised tool schema."""
    schema = TOOL_SCHEMAS.get(tool_name)
    if schema is None:
        return f"Unknown tool: {tool_name}"

    for name in schema.get("required", []):
        if name not in arguments:
            return f"Missing required tool argument: {name}"

    properties = schema["properties"]
    for name, value in arguments.items():
        if name not in properties:
            return f"Unsupported tool argument: {name}"
        specification = properties[name]
        expected = specification["type"]
        valid = (
            (expected == "string" and isinstance(value, str))
            or (expected == "integer" and type(value) is int)
            or (
                expected == "number"
                and type(value) in (int, float)
                and isfinite(value)
            )
        )
        if not valid:
            return f"{name} must be a {expected}."
        if "enum" in specification and value not in specification["enum"]:
            return f"Unsupported {name}: {value}"
    return None


# ==================================================
# EXCEPTIONS
# ==================================================


class ChatUnavailable(Exception):
    """The chat service cannot currently accept a request."""


class ChatProviderError(Exception):
    """An external provider failed without exposing its details."""


# ==================================================
# ROUTING TOOL EXECUTION
# ==================================================


def compact_route_for_chat(result):
    """Keep only the information the chatbot needs to explain the routes."""

    route_fields = [
        "distance_m",
        "travel_time_min",
        "mean_utci_c",
        "mean_pet_c",
    ]

    compact = {
        key: result[key]
        for key in [
            "departure_time",
            "user_type",
            "thermal_raster_used",
            "pet_raster_used",
            "comparison",
        ]
        if key in result
    }

    compact["origin"] = result.get("origin")
    compact["destination"] = result.get("destination")

    compact["routes"] = {}

    for route_name, route in result.get("routes", {}).items():
        compact_route = {key: route[key] for key in route_fields if key in route}
        # The routing raster is UTCI; present it as such to the model.
        if "mean_pet_c" in compact_route:
            compact_route["mean_utci_c"] = compact_route.pop("mean_pet_c")
        steps = []

        for edge in route.get("edges", []):
            road_name = edge.get("road_name") or "Unnamed road segment"
            distance_m = edge.get("length_m", 0)
            travel_time_min = edge.get("travel_time_min", 0)

            if (
                steps
                and steps[-1]["road_name"] == road_name
                and road_name != "Unnamed road segment"
            ):
                steps[-1]["distance_m"] += distance_m
                steps[-1]["travel_time_min"] += travel_time_min
            else:
                steps.append(
                    {
                        "step": len(steps) + 1,
                        "road_name": road_name,
                        "distance_m": distance_m,
                        "travel_time_min": travel_time_min,
                    }
                )

        compact_route["steps"] = steps
        compact["routes"][route_name] = compact_route

    return json_safe(compact)


def execute_routing_tool(arguments: dict, user_role: str) -> dict:
    """
    Execute the destination-routing function.

    The current routing implementation is pedestrian-focused.
    Delivery-driver routing is rejected until vehicle speeds,
    road access restrictions and vehicle-specific rules are added.
    """

    if user_role == "delivery_driver":
        return {
            "error": (
                "Delivery-driver routing is not fully implemented yet. "
                "The current routing engine supports pedestrian routing."
            )
        }

    required_arguments = [
        "origin_lon",
        "origin_lat",
        "category",
        "departure_time",
    ]

    missing = [key for key in required_arguments if key not in arguments]

    if missing:
        return {"error": f"Missing required routing arguments: {missing}"}

    try:
        origin_lon = float(arguments["origin_lon"])
        origin_lat = float(arguments["origin_lat"])

        if not (-180 <= origin_lon <= 180):
            raise ValueError("Longitude must be between -180 and 180.")

        if not (-90 <= origin_lat <= 90):
            raise ValueError("Latitude must be between -90 and 90.")

        category = str(arguments["category"]).strip().lower()

        departure_time = str(arguments["departure_time"]).strip()

        top_n = int(arguments.get("top_n", 2))

        if not 1 <= top_n <= 10:
            raise ValueError("top_n must be between 1 and 10.")

        results = find_destination_routes(
            origin_lon=origin_lon,
            origin_lat=origin_lat,
            category=category,
            departure_time=departure_time,
            user_type="pedestrian",
            top_n=top_n,
        )

        if not results:
            return {
                "message": (
                    f"No reachable destinations found in category "
                    f"'{category}'. Try another category or starting location."
                ),
                "destinations": [],
            }

        # Return only the information the chatbot needs.
        # Avoid sending every road coordinate and node to Groq.
        destinations = []

        for result in results:

            coolest = result["coolest_route"]
            balanced = result["balanced_route"]

            destinations.append(
                {
                    "destination": result["destination"],
                    "coolest_route": {
                        "distance_m": coolest["distance_m"],
                        "travel_time_min": coolest["travel_time_min"],
                        "mean_pet_c": coolest["mean_pet_c"],
                        "origin_snap_m": coolest["origin_snap_m"],
                        "destination_snap_m": coolest["destination_snap_m"],
                        "geometry": coolest["geometry"],
                    },
                    "balanced_route": {
                        "distance_m": balanced["distance_m"],
                        "travel_time_min": balanced["travel_time_min"],
                        "mean_pet_c": balanced["mean_pet_c"],
                    },
                    "thermal_raster": result["pet_raster_used"],
                }
            )

        return {
            "message": "Destination routes calculated successfully.",
            "category": category,
            "departure_time": departure_time,
            "number_of_results": len(destinations),
            "destinations": destinations,
        }

    except (ValueError, nx.NetworkXNoPath) as error:
        return {"error": str(error)}

    except FileNotFoundError as error:
        logger.exception("Routing data file could not be found.")
        return {"error": f"Routing data unavailable: {error}"}

    except Exception:
        logger.exception("Unexpected routing error.")
        return {"error": ("An unexpected error occurred while calculating routes.")}


def _endpoint(arguments: dict, prefix: str, label: str):
    """A route end as (lon, lat, name): a known place name or coordinates."""
    name = arguments.get(f"{prefix}_name")
    if name:
        place = resolve_place(name)
        return place["longitude"], place["latitude"], place["name"]
    lon, lat = arguments.get(f"{prefix}_lon"), arguments.get(f"{prefix}_lat")
    if lon is None or lat is None:
        raise ValueError(f"{label}: give a known place name or longitude and latitude.")
    lon, lat = float(lon), float(lat)
    if not (-180 <= lon <= 180 and -90 <= lat <= 90):
        raise ValueError(f"{label}: coordinates are out of range.")
    return lon, lat, None


# ==================================================
# TOOL DISPATCHER
# ==================================================


def dispatch_tool(tool_call, timezone: str, user_role: str):
    """
    Send a tool call to the correct Python function.

    Routing calls go to routing.py.
    Existing tool calls go to tools.py.
    """

    tool_name = tool_call.function.name

    try:
        arguments = json.loads(tool_call.function.arguments or "{}")

        if not isinstance(arguments, dict):
            raise ValueError("Tool arguments must be a JSON object.")

    except (json.JSONDecodeError, ValueError) as error:
        return {"error": f"Invalid tool arguments: {error}"}

    validation_error = tool_argument_error(tool_name, arguments)
    if validation_error:
        return {"error": validation_error}

    # New destination-routing tool.
    if tool_name == "find_destination_routes":
        return execute_routing_tool(arguments, user_role)

    if tool_name == "comfortable_hours":
        try:
            return comfortable_hours(
                destination_name=arguments.get("destination_name"),
                longitude=arguments.get("longitude"),
                latitude=arguments.get("latitude"),
                date=arguments.get("date"),
                top_n=int(arguments.get("top_n", 5)),
            )
        except (ValueError, FileNotFoundError) as error:
            return {"error": str(error)}
        except Exception:
            logger.exception("Comfortable-hours analysis failed.")
            return {"error": "Could not calculate comfortable hours."}

    if tool_name == "suggest_interventions":
        try:
            return suggest_interventions(
                top_n=int(arguments.get("top_n", 6)),
                objective=arguments.get(
                    "objective",
                    "improve outdoor thermal comfort",
                ),
            )
        except (ValueError, FileNotFoundError) as error:
            return {"error": str(error)}
        except Exception:
            logger.exception("Intervention analysis failed.")
            return {"error": "Could not retrieve intervention candidates."}

    if tool_name == "find_coolest_path":

        if user_role == "delivery_driver":
            return {
                "error": (
                    "Delivery-driver routing is not implemented yet. "
                    "The current routing engine supports pedestrian routing."
                )
            }

        try:
            if not arguments.get("departure_time"):
                raise ValueError("Please provide a departure time.")
            departure_time = normalize_departure_time(
                str(arguments["departure_time"]), timezone=timezone
            )
            start_lon, start_lat, start_name = _endpoint(arguments, "start", "Start")
            end_lon, end_lat, end_name = _endpoint(arguments, "end", "Destination")

            result = find_coolest_path(
                start_lon=start_lon,
                start_lat=start_lat,
                end_lon=end_lon,
                end_lat=end_lat,
                departure_time=departure_time,
                user_type=arguments.get("user_type", "pedestrian"),
            )
            result["origin"]["name"] = start_name
            result["destination"]["name"] = end_name
            return result

        except (KeyError, ValueError, ToolValidationError, nx.NetworkXNoPath) as error:
            return {"error": str(error)}

        except FileNotFoundError as error:
            return {"error": f"Routing data unavailable: {error}"}

        except Exception:
            logger.exception("Shortest vs coolest route calculation failed.")
            return {"error": "Could not calculate the alternative routes."}

    # Existing ShadePath tools.
    return {"error": f"Unknown tool: {tool_name}"}


# ==================================================
# CHATBOT CLASS
# ==================================================


class ShadePathChatbot:

    def __init__(
        self,
        client,
        model="openai/gpt-oss-120b",
        timezone="Europe/Amsterdam",
    ):
        self.client = client
        self.model = model
        self.timezone = timezone

        self.sessions = {}

        self._lock = RLock()

    # --------------------------------------------------
    # SESSION MANAGEMENT
    # --------------------------------------------------

    def get_session(
        self,
        session_id: str,
        user_role: str,
    ) -> list:

        if user_role not in VALID_ROLES:
            raise ValueError(f"Invalid user role: {user_role}")

        if session_id not in self.sessions:

            if len(self.sessions) >= 128:
                raise ChatUnavailable(
                    "Conversation capacity reached; restart the local server."
                )

            self.sessions[session_id] = {
                "role": user_role,
                "messages": [
                    {
                        "role": "system",
                        "content": build_system_prompt(
                            user_role,
                            self.timezone,
                        ),
                    }
                ],
            }

        session = self.sessions[session_id]

        # Update the role instructions if the role changes.
        if session["role"] != user_role:

            session["role"] = user_role

            session["messages"][0] = {
                "role": "system",
                "content": build_system_prompt(
                    user_role,
                    self.timezone,
                ),
            }

        return session["messages"]

    # --------------------------------------------------
    # CONVERSATION HISTORY
    # --------------------------------------------------

    def trim_history(self, messages: list):
        """
        Trim old conversation turns without cutting into
        an assistant tool-call / tool-response sequence.
        """

        while len(messages) > MAX_HISTORY_MESSAGES:

            next_user_index = next(
                (
                    index
                    for index, message in enumerate(messages[2:], start=2)
                    if message.get("role") == "user"
                ),
                None,
            )

            if next_user_index is None:
                break

            del messages[1:next_user_index]

    # --------------------------------------------------
    # MAIN CHAT FUNCTION
    # --------------------------------------------------

    def _chat(
        self,
        user_message: str,
        session_id: str = "default",
        user_role: str = "citizen",
    ) -> str:

        if not isinstance(user_message, str) or not user_message.strip():
            return "Please enter a message."

        messages = self.get_session(
            session_id,
            user_role,
        )

        # Refresh the system prompt and current time on every turn.
        messages[0] = {
            "role": "system",
            "content": build_system_prompt(
                user_role,
                self.timezone,
            ),
        }

        turn_start = len(messages)

        messages.append(
            {
                "role": "user",
                "content": user_message.strip(),
            }
        )

        try:

            # Allow several rounds of tool calls.
            for _ in range(MAX_TOOL_ROUNDS):

                response = self.client.chat.completions.create(
                    model=self.model,
                    messages=messages,
                    tools=ALL_TOOLS,
                    tool_choice="auto",
                )

                assistant_message = response.choices[0].message

                messages.append(assistant_message.model_dump(exclude_none=True))

                # No more tool calls: return the normal answer.
                if not assistant_message.tool_calls:

                    answer = assistant_message.content or (
                        "I couldn't generate a response."
                    )

                    self.trim_history(messages)

                    return answer

                # Execute every requested tool call.

                # Execute every requested tool call.
                for tool_call in assistant_message.tool_calls:

                    tool_name = tool_call.function.name

                    result = dispatch_tool(
                        tool_call=tool_call,
                        timezone=self.timezone,
                        user_role=user_role,
                    )

                    # Reduce the Q2 result before sending it back to Groq.
                    if tool_name == "find_coolest_path" and "error" not in result:
                        result_for_chat = compact_route_for_chat(result)
                    else:
                        result_for_chat = result

                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": tool_call.id,
                            "content": json.dumps(
                                result_for_chat,
                                ensure_ascii=False,
                                default=str,
                            ),
                        }
                    )

            # Prevent endless tool-calling loops.
            logger.warning("Maximum tool rounds reached.")

            answer = (
                "I couldn't complete the request after several "
                "tool operations. Please try simplifying your request."
            )

            messages.append(
                {
                    "role": "assistant",
                    "content": answer,
                }
            )

            self.trim_history(messages)

            return answer

        except Exception:

            logger.exception("Chat provider request failed.")

            # Remove the incomplete turn so it cannot corrupt
            # the next conversation.
            del messages[turn_start:]

            raise ChatProviderError(
                "The chat provider is temporarily unavailable."
            ) from None

    # --------------------------------------------------
    # PUBLIC CHAT METHOD
    # --------------------------------------------------

    def chat(
        self,
        user_message: str,
        session_id: str = "default",
        user_role: str = "citizen",
    ) -> str:

        # Prevent simultaneous turns from interleaving histories.
        with self._lock:

            return self._chat(
                user_message,
                session_id,
                user_role,
            )
