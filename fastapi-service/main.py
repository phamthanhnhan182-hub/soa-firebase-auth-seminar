"""
SERVICE THỨ 2 (Python / FastAPI): THỐNG KÊ CHUYÊN CẦN
- Tự verify CÙNG một Firebase ID Token mà trình duyệt gửi cho NodeJS (401 nếu sai).
- Tự kiểm tra vai trò giảng viên (403 nếu không phải).
- Gọi NodeJS lấy dữ liệu điểm danh, chuyển tiếp nguyên token của người dùng
  (service-to-service: NodeJS lại verify token lần nữa -> zero-trust).

Chạy:  pip install -r requirements.txt  &&  uvicorn main:app --port 8000
(hoặc để docker compose tự chạy)
"""
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

import firebase_admin
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth

from stats import compute_stats

PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "soa-firebase-demo")
NODE_API_URL = os.getenv("NODE_API_URL", "http://localhost:3000").rstrip("/")
TEACHER_EMAILS = {e.strip().lower() for e in os.getenv("TEACHER_EMAILS", "giangvien@soa-demo.com").split(",") if e.strip()}
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if o.strip()]
AT_RISK_THRESHOLD = int(os.getenv("AT_RISK_THRESHOLD", "80"))

# Chỉ cần projectId để verify token (không cần service account key)
firebase_admin.initialize_app(options={"projectId": PROJECT_ID})

app = FastAPI(title="SOA Attend - Stats service (FastAPI)")
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET"], allow_headers=["Authorization"])

bearer = HTTPBearer(auto_error=False)


def role_of(decoded: dict) -> str:
    """Giống hệt roleOf() bên NodeJS: custom claim 'role' trước, rồi tới danh sách email."""
    if decoded.get("role") in ("teacher", "student"):
        return decoded["role"]
    return "teacher" if (decoded.get("email") or "").lower() in TEACHER_EMAILS else "student"


def verify_firebase_token(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    """Dependency tương đương middleware verifyFirebaseToken bên NodeJS."""
    if cred is None or cred.scheme.lower() != "bearer":
        raise HTTPException(401, detail='Thiếu header "Authorization: Bearer <token>".')
    try:
        decoded = auth.verify_id_token(cred.credentials)
    except auth.ExpiredIdTokenError:
        raise HTTPException(401, detail="Token đã hết hạn (ID Token chỉ sống 1 giờ).")
    except (auth.InvalidIdTokenError, ValueError) as e:
        raise HTTPException(401, detail=f"Token không hợp lệ: {e}")
    decoded["_raw"] = cred.credentials
    decoded["_role"] = role_of(decoded)
    return decoded


def require_teacher(user: dict = Depends(verify_firebase_token)) -> dict:
    if user["_role"] != "teacher":
        raise HTTPException(403, detail="Chỉ giảng viên mới xem được thống kê.")
    return user


def call_node(path: str, token: str) -> dict:
    """Gọi NodeJS, chuyển tiếp chính token của người dùng."""
    req = urllib.request.Request(f"{NODE_API_URL}{path}", headers={"Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=5) as res:
            return json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("message")
        except Exception:  # noqa: BLE001
            msg = None
        raise HTTPException(e.code, detail=msg or f"NodeJS trả về lỗi {e.code}")
    except (urllib.error.URLError, TimeoutError):
        raise HTTPException(502, detail=f"Không gọi được NodeJS service tại {NODE_API_URL}.")


def iso(ts: int) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


@app.get("/api/public")
def public():
    return {"message": "Dữ liệu công khai từ FastAPI."}


@app.get("/api/protected")
def protected(user: dict = Depends(verify_firebase_token)):
    return {
        "success": True,
        "service": "Python / FastAPI",
        "message": "Thành công! FastAPI cũng chấp nhận token này.",
        "user_info": {
            "uid": user["uid"],
            "email": user.get("email"),
            "email_verified": user.get("email_verified"),
            "sign_in_provider": user.get("firebase", {}).get("sign_in_provider"),
            "role": user["_role"],
            "issued_at": iso(user["iat"]),
            "expires_at": iso(user["exp"]),
        },
    }


@app.get("/api/stats/classes/{class_id}")
def class_stats(class_id: str, user: dict = Depends(require_teacher)):
    data = call_node(f"/api/classes/{urllib.parse.quote(class_id, safe='')}/export", user["_raw"])
    result = compute_stats(data, AT_RISK_THRESHOLD)
    result["service"] = "Python / FastAPI"
    result["generatedAt"] = int(datetime.now(tz=timezone.utc).timestamp() * 1000)
    return result


@app.get("/api/health")
def health():
    return {"ok": True, "projectId": PROJECT_ID, "nodeApi": NODE_API_URL}
