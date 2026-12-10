"""Validated tool schemas and execution against illustrative data."""
import inspect
import json
import logging
from typing import Any

import dateparser

from .dummy import comfortable_hours, find_coolest_path, suggest_interventions
from .prompts import get_current_datetime

logger = logging.getLogger(__name__)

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
    timezone="Europe/Amsterdam",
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
        reference_time = get_current_datetime(timezone)

    parsed_time = dateparser.parse(
        time_expression,
        settings={
            "RELATIVE_BASE": reference_time,
            "TIMEZONE": timezone,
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


def execute_tool(tool_call, timezone="Europe/Amsterdam") -> dict:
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
                arguments["departure_time"], timezone=timezone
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


