import psycopg
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

DATABASE_URL = "postgresql+psycopg://localhost/sciflow"

engine = create_engine(DATABASE_URL)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)

class Base(DeclarativeBase):
    pass


def get_connection():
    return psycopg.connect("dbname=sciflow")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
