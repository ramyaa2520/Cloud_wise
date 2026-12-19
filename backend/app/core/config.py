import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


class Settings:
    PROJECT_NAME: str = "CloudWise AI | Intelligent Cloud Optimization"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://cloudwise:cloudwise@127.0.0.1:55432/cloud_optimizer",
    )
    if DATABASE_URL.endswith("/cloudwise"):
        DATABASE_URL = DATABASE_URL[: -len("/cloudwise")] + "/cloud_optimizer"
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "cloudwise-local-dev-jwt-secret-key-2026")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "10080"))
    FRONTEND_ORIGIN: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
    MONTHLY_BUDGET_USD: float = float(os.getenv("MONTHLY_BUDGET_USD", "5000"))


settings = Settings()
