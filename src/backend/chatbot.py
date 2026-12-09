import os
import json
from dotenv import load_dotenv
from groq import Groq
from backend.dummy import *

# ==========================================
# INITIALIZATION
# ==========================================

load_dotenv()

api_key = os.getenv("GROQ_API_KEY")

if not api_key:
    raise ValueError("GROQ_API_KEY not found in .env file")

client = Groq(api_key=api_key)

MODEL = "openai/gpt-oss-120b"


# ==========================================
# SYSTEM PROMPT
# ==========================================

SYSTEM_PROMPT = """
You are ShadePath, an urban climate comfort assistant.

You help citizens, pedestrians, delivery drivers,
and urban planners make better decisions using
urban microclimate and city network data.

You have access to three functions:

1. comfortable_hours:
Finds the most comfortable hours to spend outdoors
at a particular location.

2. find_coolest_path:
Finds the coolest walking route between two locations
at a specified departure time.

3. suggest_interventions:
Suggests urban design interventions to improve
pedestrian connectivity and outdoor thermal comfort.

RULES:

- Identify which of the three tasks the user is asking.
- Call the corresponding function when enough information
  is available.
- If essential information is missing, ask the user
  for clarification instead of inventing it.
- Never invent temperature, shade scores, walking times,
  route information, or intervention impacts.
- Clearly communicate when information is demo data.
- Explain your recommendations in simple language.

For outdoor comfort, consider shade, air temperature,
wind, humidity and mean radiant temperature when available.

For routes, prioritize thermal comfort while considering
distance, travel time and connectivity.

For urban planning, distinguish between suggested
interventions and measured or simulated improvements.

Be friendly, concise and informative.
"""


# ==========================================
# DEFINE THE TOOLS AVAILABLE TO THE AI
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
                    "date": {"type": "string", "description": "Date, or today"},
                },
                "required": ["location"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "find_coolest_path",
            "description": (
                "Find the coolest route between two locations "
                "at a specified departure time. Can be used "
                "for pedestrians or delivery drivers."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "start": {"type": "string", "description": "Starting location"},
                    "destination": {"type": "string", "description": "Destination"},
                    "departure_time": {
                        "type": "string",
                        "description": "Departure time",
                    },
                    "user_type": {
                        "type": "string",
                        "enum": ["pedestrian", "delivery_driver", "cyclist"],
                        "description": "Type of user",
                    },
                },
                "required": ["start", "destination", "departure_time"],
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
                    "area": {"type": "string", "description": "Area to analyze"},
                    "objective": {
                        "type": "string",
                        "description": "Planning objective",
                    },
                },
                "required": ["area"],
            },
        },
    },
]


# ==========================================
# CONNECT TOOL NAMES TO PYTHON FUNCTIONS
# ==========================================

available_functions = {
    "comfortable_hours": comfortable_hours,
    "find_coolest_path": find_coolest_path,
    "suggest_interventions": suggest_interventions,
}


# ==========================================
# CHAT FUNCTION
# ==========================================

messages = [{"role": "system", "content": SYSTEM_PROMPT}]


def chat(user_message):

    messages.append({"role": "user", "content": user_message})

    response = client.chat.completions.create(
        model=MODEL, messages=messages, tools=tools, tool_choice="auto"
    )

    assistant_message = response.choices[0].message

    messages.append(assistant_message.model_dump(exclude_none=True))

    # Execute requested functions
    if assistant_message.tool_calls:

        for tool_call in assistant_message.tool_calls:

            function_name = tool_call.function.name

            arguments = json.loads(tool_call.function.arguments)

            function_to_call = available_functions.get(function_name)

            if function_to_call:

                result = function_to_call(**arguments)

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tool_call.id,
                        "content": json.dumps(result),
                    }
                )

        # Ask the AI to explain the function results
        final_response = client.chat.completions.create(model=MODEL, messages=messages)

        answer = final_response.choices[0].message.content

        messages.append({"role": "assistant", "content": answer})

        return answer

    return assistant_message.content


# ==========================================
# CHATBOT LOOP
# ==========================================


def chatbot():
    print("\nWelcome to ShadePath!")
    print("Ask me about outdoor comfort, cool routes,")
    print("or urban planning interventions.")
    print("Type 'exit' to quit.\n")

    while True:
        message = input("You: ")

        if message.lower().strip() == "exit":
            print("ShadePath: See you next time!")
            break

        try:
            answer = chat(message)
            print("\nShadePath:", answer, "\n")

        except Exception as e:
            print("Error:", e)


if __name__ == "__main__":
    chatbot()
