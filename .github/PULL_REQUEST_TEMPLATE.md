## Summary

<!-- Describe what this pull request changes and why. -->

## Related Issue

<!-- Link any related issue, e.g. Closes #123 -->

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Security / RBAC / Auth hardening
- [ ] UI / Responsive design update
- [ ] Documentation / CI / Infra update

## Verification Checklist

- [ ] `npm run lint` passed (`tsc --noEmit`)
- [ ] `npm test` passed (`server`, `rbacSecurity`, `router`, `aiEval`, `ui`)
- [ ] `npm run build` passed cleanly
- [ ] `npm run test:e2e` passed in Chromium
- [ ] Python RAG tests passed (`ai-service/`) if backend RAG files changed
- [ ] Confirmed no secrets, `.env` values, or untracked artifacts are included
