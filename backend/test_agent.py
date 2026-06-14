"""
AuraMind — End-to-End Agent Test
Tests the full pipeline without needing the HTTP server running.

Run:
  venv\Scripts\python.exe test_agent.py
"""

from agent import run_agent

CASES = [
    {
        "label": "HEALTHY STUDENT",
        "data": dict(student_id="s1", student_name="Arjun",
                     steps_per_day=9500, screen_time_night=20,
                     sleep_hours=7.5, location_diversity=0.8, mood_score=4),
    },
    {
        "label": "MODERATE RISK STUDENT",
        "data": dict(student_id="s2", student_name="Priya",
                     steps_per_day=3200, screen_time_night=95,
                     sleep_hours=5.5, location_diversity=0.3, mood_score=2),
    },
    {
        "label": "HIGH RISK STUDENT",
        "data": dict(student_id="s3", student_name="Chetak",
                     steps_per_day=400, screen_time_night=220,
                     sleep_hours=3.5, location_diversity=0.05, mood_score=1),
    },
]

def run_tests():
    print("=" * 55)
    print("  AuraMind — Agent Pipeline Test")
    print("=" * 55)

    all_passed = True

    for case in CASES:
        print(f"\n--- {case['label']} ---")
        try:
            result = run_agent(**case["data"])

            print(f"  Risk Score : {result['risk_score']}")
            print(f"  Risk Level : {result['risk_level']}")
            print(f"  Action     : {result['action']}")
            if result["message"]:
                print(f"  Message    : {result['message']}")
            else:
                print(f"  Message    : (silent — low risk)")

            # Basic assertions
            assert result["risk_level"] in ("low", "moderate", "high"), "Bad risk_level"
            assert result["action"] in ("none", "nudge_student", "alert_parent"), "Bad action"
            assert 0.0 <= result["risk_score"] <= 1.0, "risk_score out of range"

            print(f"  ✓ PASSED")

        except Exception as e:
            print(f"  ✗ FAILED: {e}")
            all_passed = False

    print("\n" + "=" * 55)
    if all_passed:
        print("  All tests passed! Backend is ready.")
    else:
        print("  Some tests failed. Check errors above.")
    print("=" * 55)
    print("\nNext step:")
    print("  venv\\Scripts\\python.exe -m uvicorn main:app --reload")

if __name__ == "__main__":
    run_tests()
