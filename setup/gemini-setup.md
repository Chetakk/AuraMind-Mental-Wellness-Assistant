# Gemini API Key Setup Guide for AuraMind

    ## Step 1: Get Your Free Gemini API Key
    1. Go to **https://aistudio.google.com**
    2. Sign in with your **Google account**
    3. Click **"Get API key"** (top left or in the menu)
    4. Click **"Create API key"**
    5. Select **"Create API key in new project"**
    6. Your key will appear — it looks like `AIzaSy...`
    7. Click **Copy**

> **Free tier limits:** 15 requests/minute, 1 million tokens/day — more than enough for a demo.

## Step 2: Save the Key
Paste it into `backend/.env`:
```
GEMINI_API_KEY=AIzaSy_your_key_here
```

## Step 3: Verify It Works (Optional)
Run this quick test in Python:
```python
import google.generativeai as genai

genai.configure(api_key="YOUR_KEY_HERE")
model = genai.GenerativeModel("gemini-1.5-flash")
response = model.generate_content("Say hello in one sentence.")
print(response.text)
```

If you see a response, you're good to go!

## Model We're Using
- **gemini-1.5-flash** — fast, free, perfect for generating nudge messages and parenting tips

## Done!
Your Gemini API key is ready. Your `backend/.env` should now have both:
```
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_KEY=your_anon_public_key_here
GEMINI_API_KEY=AIzaSy_your_key_here
```

Next step: Start the backend → [backend/](../backend/)
