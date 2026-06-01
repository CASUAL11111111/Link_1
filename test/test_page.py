import requests

try:
    response = requests.get("http://localhost:9000/dashboard")
    print(f"Status: {response.status_code}")
    print(f"Content length: {len(response.text)}")
    if response.status_code == 200:
        print("SUCCESS! Page is working!")
    else:
        print(f"Failed with status {response.status_code}")
        print(response.text[:500])
except Exception as e:
    print(f"Error: {e}")
