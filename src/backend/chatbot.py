import os
import json
import logging
import inspect
from typing import Any

from dotenv import load_dotenv
from groq import Groq

from datetime import datetime
from zoneinfo import ZoneInfo
import dateparser

from dummy import (
    comfortable_hours,
    find_coolest_path,
    suggest_interventions,
)

# ==========================================
# CONFIGURATION
# ==========================================

load_dotenv()

MODEL = "openai/gpt-oss-120b"

MAX_TOOL_ROUNDS = 5
MAX_HISTORY_MESSAGES = 40

VALID_ROLES = {
    "citizen",
    "delivery_driver",
    "urban_planner",
}

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

logger = logging.getLogger("shadepath")

# ==========================================
# TIME CONFIGURATION
# ==========================================

TIME_ZONE = os.getenv("SHADEPATH_TIMEZONE", "Europe/Amsterdam")


def get_current_datetime():
    return datetime.now(ZoneInfo(TIME_ZONE))


def get_time_context():
    now = get_current_datetime()

    return f"""
CURRENT DATE AND TIME:

Date: {now.strftime("%A, %d %B %Y")}
Time: {now.strftime("%H:%M")}
Timezone: {TIME_ZONE}
UTC offset: {now.strftime("%z")}

Use this information to interpret relative dates and times.
For example:
- "in 2 hours" means two hours after the current time.
- "tomorrow" means the next calendar day.
- "tonight" refers to the upcoming evening.

Never assume the current time is midnight.
Never use your own training-time knowledge to determine the current date.
"""


# ==========================================
# SYSTEM PROMPT
# ==========================================

BASE_SYSTEM_PROMPT = """
You are ShadePath, an urban climate comfort assistant.

You help citizens, pedestrians, delivery drivers and urban planners
make better decisions using urban microclimate and city network data.

You have access to three functions:

1. comfortable_hours:
Finds the most comfortable hours to spend outdoors
at a particular location.

2. find_coolest_path:
Finds the coolest route between two locations
at a specified departure time.

3. suggest_interventions:
Suggests urban design interventions to improve
pedestrian connectivity and outdoor thermal comfort.

GENERAL RULES:

- Identify which task the user is asking about.
- Call the corresponding function when enough information is available.
- Ask for missing essential information instead of inventing it.
- Never invent temperatures, shade scores, walking times,
  route information or intervention impacts.
- Clearly communicate when information is demo data.
- Explain recommendations in simple language.
- Do not claim that a suggested intervention has been simulated
  or measured unless the backend explicitly provides that evidence.
- Use the available tool results as the source of truth.
- Do not pretend a tool succeeded if it returned an error.

OUTDOOR COMFORT:

Consider shade, air temperature, wind, humidity and mean radiant
temperature when those variables are available.

Do not assume that shade alone guarantees thermal comfort.

ROUTES:

Prioritize thermal comfort while considering distance,
travel time and connectivity.

URBAN PLANNING:

Distinguish between suggested interventions and measured
or simulated improvements.

Be friendly, concise and informative.
"""


ROLE_INSTRUCTIONS = {
    "citizen": """
The user is a citizen.
Prioritize accessible explanations, outdoor comfort,
practical walking advice and understandable recommendations.
""",
    "delivery_driver": """
The user is a delivery driver.
Prioritize practical route choices, travel time,
connectivity and thermal exposure.
Do not assume the user is walking unless specified.
""",
    "urban_planner": """
The user is an urban planner.
Prioritize network connectivity, pedestrian accessibility,
thermal comfort, intervention opportunities and planning trade-offs.
Clearly distinguish hypotheses from measured results.
""",
}


def build_system_prompt(user_role: str) -> str:
    return (
        BASE_SYSTEM_PROMPT
        + "\n\nUSER ROLE:\n"
        + ROLE_INSTRUCTIONS[user_role]
        + "\n\n"
        + get_time_context()
    )


# ==========================================
# TOOL DEFINITIONS
# ==========================================

tools = [
    {
        "type": "function",
        "function": {
            "name": "comfortable_hours",
            "description": (
                "Find the most comfortable hours for outdoor "
                "activities at a specified location and date."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {
                        "type": "string",
                        "description": "Location or place name",
                    },
                    "date": {
                        "type": "string",
                        "description": "Date, or today",
                    },
                },
                "required": ["location"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "find_coolest_path",
            "description": (
                "Find the coolest route between two locations "
                "at a specified departure time."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "start": {
                        "type": "string",
                        "description": "Starting location",
                    },
                    "destination": {
                        "type": "string",
                        "description": "Destination",
                    },
                    "departure_time": {
                        "type": "string",
                        "description": (
                            "Desired departure time. Resolve relative expressions "
                            "such as 'in 2 hours' using the current date and time. "
                            "Return an absolute ISO 8601 datetime with timezone."
                        ),
                    },
                    "user_type": {
                        "type": "string",
                        "enum": [
                            "pedestrian",
                            "delivery_driver",
                            "cyclist",
                        ],
                        "description": "Type of user",
                    },
                },
                "required": [
                    "start",
                    "destination",
                    "departure_time",
                ],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "suggest_interventions",
            "description": (
                "Suggest urban design interventions to improve "
                "pedestrian connectivity or thermal comfort."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "area": {
                        "type": "string",
                        "description": "Area to analyze",
                    },
                    "objective": {
                        "type": "string",
                        "description": "Planning objective",
                    },
                },
                "required": ["area"],
                "additionalProperties": False,
            },
        },
    },
]


# ==========================================
# AVAILABLE BACKEND FUNCTIONS
# ==========================================

available_functions = {
    "comfortable_hours": comfortable_hours,
    "find_coolest_path": find_coolest_path,
    "suggest_interventions": suggest_interventions,
}


# Create a lookup for each tool's parameter schema.
tool_schemas = {
    tool["function"]["name"]: tool["function"]["parameters"] for tool in tools
}


# ==========================================
# ARGUMENT VALIDATION
# ==========================================


class ToolValidationError(Exception):
    """Raised when tool arguments are invalid."""


def validate_arguments(function_name: str, arguments: Any) -> dict:
    """
    Validate model-generated arguments against the tool schema
    and the actual Python function signature.
    """

    if function_name not in available_functions:
        raise ToolValidationError("Unknown function requested.")

    if not isinstance(arguments, dict):
        raise ToolValidationError("Tool arguments must be a JSON object.")

    schema = tool_schemas[function_name]

    properties = schema["properties"]
    required = schema.get("required", [])

    # Check required parameters.
    missing = [field for field in required if field not in arguments]

    if missing:
        raise ToolValidationError(f"Missing required parameters: {', '.join(missing)}")

    # Reject unexpected parameters.
    unexpected = [field for field in arguments if field not in properties]

    if unexpected:
        raise ToolValidationError(f"Unexpected parameters: {', '.join(unexpected)}")

    # Validate parameter types and allowed values.
    for field, value in arguments.items():
        field_schema = properties[field]
        expected_type = field_schema.get("type")

        if expected_type == "string":
            if not isinstance(value, str) or not value.strip():
                raise ToolValidationError(
                    f"Parameter '{field}' must be a non-empty string."
                )

        allowed_values = field_schema.get("enum")

        if allowed_values and value not in allowed_values:
            raise ToolValidationError(
                f"Invalid value for '{field}'. " f"Allowed values: {allowed_values}"
            )

    # Check compatibility with the actual Python function.
    function = available_functions[function_name]
    signature = inspect.signature(function)

    try:
        signature.bind(**arguments)
    except TypeError as error:
        raise ToolValidationError(f"Invalid function arguments: {error}") from error

    return arguments


# ==========================================
# TOOL EXECUTION
# ==========================================


def normalize_departure_time(
    time_expression: str,
    reference_time=None,
) -> str:
    """
    Convert natural-language departure times into
    timezone-aware ISO 8601 timestamps.

    Examples:
        "in 2 hours"
        "tomorrow at 09:00"
        "at 16:00"
    """

    if reference_time is None:
        reference_time = get_current_datetime()

    parsed_time = dateparser.parse(
        time_expression,
        settings={
            "RELATIVE_BASE": reference_time,
            "TIMEZONE": TIME_ZONE,
            "RETURN_AS_TIMEZONE_AWARE": True,
            "PREFER_DATES_FROM": "future",
        },
    )

    if parsed_time is None:
        raise ToolValidationError(
            f"Could not understand departure time: {time_expression}"
        )

    # Return a timestamp with timezone information.
    return parsed_time.isoformat()


def execute_tool(tool_call) -> dict:
    """
    Execute a requested tool safely.

    Always returns a dictionary that can be sent back
    to the model as a tool response.
    """

    function_name = tool_call.function.name

    try:
        arguments = json.loads(tool_call.function.arguments)

        arguments = validate_arguments(
            function_name,
            arguments,
        )

        if function_name == "find_coolest_path":
            arguments["departure_time"] = normalize_departure_time(
                arguments["departure_time"]
            )

        function = available_functions[function_name]

        logger.info("Executing tool: %s", function_name)

        result = function(**arguments)

        # Ensure the result can safely be returned as JSON.
        json.dumps(result, allow_nan=False)

        return {
            "success": True,
            "data": result,
        }

    except (json.JSONDecodeError, ToolValidationError) as error:
        logger.warning(
            "Invalid tool request for %s: %s",
            function_name,
            error,
        )

        return {
            "success": False,
            "error": "The requested function had invalid arguments.",
        }

    except Exception:
        logger.exception(
            "Backend function failed: %s",
            function_name,
        )

        return {
            "success": False,
            "error": "The requested operation could not be completed.",
        }


# ==========================================
# CONVERSATION MANAGEMENT
# ==========================================


class ShadePathChatbot:

    def __init__(self):
        api_key = os.getenv("GROQ_API_KEY")

        if not api_key:
            raise ValueError("GROQ_API_KEY not found in .env file.")

        self.client = Groq(api_key=api_key)

        # Each session has its own role and conversation history.
        self.sessions = {}

    def get_session(
        self,
        session_id: str,
        user_role: str,
    ) -> list:

        if user_role not in VALID_ROLES:
            raise ValueError(f"Invalid user role: {user_role}")

        if session_id not in self.sessions:
            self.sessions[session_id] = {
                "role": user_role,
                "messages": [
                    {
                        "role": "system",
                        "content": build_system_prompt(user_role),
                    }
                ],
            }

        session = self.sessions[session_id]

        # Update the role instructions if the role changes.
        if session["role"] != user_role:
            session["role"] = user_role

            session["messages"][0] = {
                "role": "system",
                "content": build_system_prompt(user_role),
            }

        return session["messages"]

    def trim_history(self, messages: list):
        """
        Trim old conversation turns without cutting
        into an assistant tool-call / tool-response sequence.

        Keeps the system message and recent conversation.
        """

        while len(messages) > MAX_HISTORY_MESSAGES:

            # Find the next user message after the system message.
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

    # ======================================
    # CHAT FUNCTION
    # ======================================

    def chat(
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

        # Refresh the clock on every user message.
        messages[0] = {
            "role": "system",
            "content": build_system_prompt(user_role),
        }

        messages.append(
            {
                "role": "user",
                "content": user_message.strip(),
            }
        )

        try:
            # Allow the model to request multiple rounds of tools.
            for round_number in range(MAX_TOOL_ROUNDS):

                response = self.client.chat.completions.create(
                    model=MODEL,
                    messages=messages,
                    tools=tools,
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
                for tool_call in assistant_message.tool_calls:

                    result = execute_tool(tool_call)

                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": tool_call.id,
                            "content": json.dumps(result),
                        }
                    )

            # Prevent endless tool-calling loops.
            logger.warning(
                "Maximum tool rounds reached for session %s",
                session_id,
            )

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
            logger.exception(
                "Chat request failed for session %s",
                session_id,
            )

            return (
                "I'm having trouble processing your request right now. "
                "Please try again in a moment."
            )


# ==========================================
# TERMINAL INTERFACE
# ==========================================


def chatbot():

    assistant = ShadePathChatbot()

    print("\nWelcome to ShadePath!")
    print("Ask me about outdoor comfort, cool routes,")
    print("or urban planning interventions.")
    print("Type 'exit' to quit.\n")

    session_id = "terminal-user"

    print("Choose your role:")
    print("1. Citizen")
    print("2. Delivery driver")
    print("3. Urban planner")

    role_choices = {
        "1": "citizen",
        "2": "delivery_driver",
        "3": "urban_planner",
    }

    choice = input("Your choice: ").strip()

    user_role = role_choices.get(choice, "citizen")

    print(f"\nShadePath ready. Your role: {user_role}\n")

    while True:

        message = input("You: ")

        if message.strip().lower() in ["exit", "quit"]:
            print("ShadePath: See you next time!")
            break

        answer = assistant.chat(
            user_message=message,
            session_id=session_id,
            user_role=user_role,
        )

        print("\nShadePath:", answer, "\n")


if __name__ == "__main__":
    chatbot()
