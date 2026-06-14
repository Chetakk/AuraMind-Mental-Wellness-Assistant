# Ngrok Setup — Connect Mobile Apps to Your Laptop Backend

## Why Ngrok?
Your backend runs on `localhost:8000`. Your phone can't reach localhost.
Ngrok creates a public URL (e.g. `https://abc123.ngrok-free.app`) that tunnels to your laptop.

## Step 1: Install Ngrok
1. Go to **https://ngrok.com** → Sign up (free)
2. Download the Windows installer
3. Run the installer

Or install via **winget**:
```bash
winget install ngrok
```

## Step 2: Authenticate Ngrok (one-time)
1. After signing up, go to your Ngrok dashboard → "Your Authtoken"
2. Copy the token and run:
```bash
ngrok config add-authtoken YOUR_TOKEN_HERE
```

## Step 3: Start the Backend First
```bash
cd C:\Users\Chetak\Documents\GitHub\projects\Mental-Health-Help-Ai\backend
venv\Scripts\python.exe -m uvicorn main:app --reload
```

## Step 4: Start Ngrok Tunnel (new terminal)
```bash
ngrok http 8000
```

You'll see output like:
```
Forwarding   https://abc123.ngrok-free.app -> http://localhost:8000
```

Copy that `https://...ngrok-free.app` URL.

## Step 5: Update Both Apps
In **student-app/config.js**:
```js
export const BACKEND_URL = "https://abc123.ngrok-free.app";
```

In **parent-app/config.js**:
```js
export const BACKEND_URL = "https://abc123.ngrok-free.app";
```

Then restart both Expo apps (`r` in the Expo terminal).

## Done!
Your phone can now talk to your laptop backend over the internet.
The Ngrok URL changes every time you restart it — update config.js each time.
