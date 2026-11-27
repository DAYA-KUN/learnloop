import httpx

r = httpx.post(
    "http://127.0.0.1:8000/api/auth/login",
    json={"email": "teacher@learnloop.edu", "password": "password123"},
)
tok = r.json()["access_token"]
h = {"Authorization": f"Bearer {tok}"}
students = httpx.get("http://127.0.0.1:8000/api/students", headers=h).json()
maya = next(s for s in students if "Maya" in s["full_name"])
print("maya", maya["id"])
d = httpx.get(f"http://127.0.0.1:8000/api/students/{maya['id']}", headers=h)
print(d.status_code, list(d.json().keys()) if d.status_code == 200 else d.text[:400])
