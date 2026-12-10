"""Terminal entry point; application logic lives in services.chat."""
from .clients.groq import create_client
from .config import Settings
from .services.chat import ChatProviderError, ShadePathChatbot


def chatbot():
    settings = Settings.from_env()
    assistant = ShadePathChatbot(create_client(settings), settings.model, settings.timezone)
    print("Welcome to ShadePath! Type exit to quit.")
    role = input("Role (citizen/delivery_driver/urban_planner): ").strip() or "citizen"
    if role not in {"citizen", "delivery_driver", "urban_planner"}:
        print("Unknown role.")
        return
    while True:
        message = input("You: ")
        if message.strip().lower() in {"exit", "quit"}:
            return
        try:
            print("ShadePath:", assistant.chat(message, "terminal-user", role))
        except ChatProviderError as error:
            print(error)


if __name__ == "__main__":
    chatbot()
