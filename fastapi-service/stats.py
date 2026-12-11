"""Tính thống kê chuyên cần từ dữ liệu NodeJS xuất ra (hàm thuần, dễ test)."""


def compute_stats(data: dict, threshold: int = 80) -> dict:
    roster = data.get("roster", [])
    sessions = [s for s in data.get("sessions", [])]
    total = len(sessions)

    students = []
    for st in roster:
        present = sum(1 for s in sessions if st["uid"] in s.get("attendees", []))
        rate = round(present * 100 / total) if total else 0
        students.append({
            "uid": st["uid"],
            "name": st.get("name") or st.get("email") or st["uid"],
            "email": st.get("email"),
            "present": present,
            "absent": total - present,
            "rate": rate,
            "atRisk": total > 0 and rate < threshold,
        })
    students.sort(key=lambda s: (s["rate"], s["name"]))

    roster_ids = {st["uid"] for st in roster}
    per_session = [{
        "id": s["id"],
        "openedAt": s["openedAt"],
        "status": s.get("status"),
        "present": len(set(s.get("attendees", [])) & roster_ids),
    } for s in sessions]

    average = round(sum(s["rate"] for s in students) / len(students)) if students and total else 0
    return {
        "class": data.get("class", {}),
        "summary": {
            "students": len(roster),
            "sessions": total,
            "averageRate": average,
            "threshold": threshold,
            "atRisk": sum(1 for s in students if s["atRisk"]),
        },
        "students": students,
        "sessions": per_session,
    }
