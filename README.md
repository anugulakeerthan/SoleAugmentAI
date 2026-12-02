# SoleAugment AI
Backend (FastAPI + SQLite + OpenCLIP) and frontend (React/Vite/Tailwind).
## Install & run
    cd backend && python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
    pip install -r requirements.txt && cp .env.example .env         # add IMAGE_API_KEY
    uvicorn app.main:app --reload --port 8000                        # API docs: http://localhost:8000/docs
    cd frontend && npm install && npm run dev                        # http://localhost:5173
## Generation
Needs an OpenAI-compatible image *edit* endpoint (default: OpenAI gpt-image-1, requires credits). Without a key, generation returns a clear error; everything else works.
## Evaluation
1. Upload catalogue images with a Product ID. 2. Generate AI variations (they inherit the Product ID). 3. In Evaluation, add >=5 labelled real-world query photos. Metrics are computed on real data only.
