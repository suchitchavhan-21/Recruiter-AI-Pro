# Contributing to Recruiter AI Pro

Thank you for contributing to **Recruiter AI Pro**. Please follow this workflow so builds, security checks, and browser tests stay green across `main`.

## Local Development Setup

```bash
git clone https://github.com/suchitchavhan-21/Recruiter-AI-Pro.git
cd Recruiter-AI-Pro
npm install
cp .env.example .env
npm run dev
```

*(Optional Python RAG microservice)*:
```bash
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Code Standards & Expectations

* Maintain **TypeScript strict mode** compliance (`npm run lint` must exit `0`).
* Keep all UI changes consistent with the **Neural Obsidian** dark design system (`src/index.css`) and verify responsive behavior across desktop, tablet, and mobile viewports.
* Never log secrets, introduce `localStorage` JWT storage, weaken CSRF/RBAC checks, or add fabricated placeholder metrics.
* Keep commits focused and formatted with Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`).

## Required Verification Before Opening a Pull Request

Run the same checks enforced by GitHub Actions ([.github/workflows/node.yml](.github/workflows/node.yml)):

```bash
npm run lint
npm test
npm run build
npm run test:e2e
npm audit --omit=dev --audit-level=high
```

If you modify `ai-service/`, also run:

```bash
cd ai-service
python -m unittest tests/test_rag_unittest.py -v
PYTHONPATH=. pytest tests -p no:cacheprovider -v
```
