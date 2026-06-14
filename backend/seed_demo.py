"""
AuraMind — Demo Seeder
Inserts demo student + parent into Supabase so the backend works immediately.

Run ONCE before starting the backend:
  venv\Scripts\python.exe seed_demo.py
"""

import os
from supabase import create_client
from dotenv import load_dotenv

load_dotenv()

supabase = create_client(os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_KEY"))

STUDENT_ID = "11111111-1111-1111-1111-111111111111"
PARENT_ID  = "22222222-2222-2222-2222-222222222222"

def seed():
    # Insert student
    try:
        supabase.table("users").upsert({
            "id":    STUDENT_ID,
            "role":  "student",
            "name":  "Chetak",
            "email": "student@auramind.demo",
        }).execute()
        print("✓ Student inserted")
    except Exception as e:
        print(f"Student insert error: {e}")

    # Insert parent linked to student
    try:
        supabase.table("users").upsert({
            "id":                 PARENT_ID,
            "role":               "parent",
            "name":               "Parent",
            "email":              "parent@auramind.demo",
            "linked_student_id":  STUDENT_ID,
        }).execute()
        print("✓ Parent inserted")
    except Exception as e:
        print(f"Parent insert error: {e}")

    print("\nDemo users ready!")
    print(f"  Student ID : {STUDENT_ID}")
    print(f"  Parent ID  : {PARENT_ID}")
    print("\nYou can now start the backend:")
    print("  venv\\Scripts\\python.exe -m uvicorn main:app --reload")

if __name__ == "__main__":
    seed()
