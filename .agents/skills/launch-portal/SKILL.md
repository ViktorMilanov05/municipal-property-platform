---
name: launch-portal
description: Start the Municipal Properties app on its dedicated local k3d cluster and open the login page in the default browser. Use when someone asks to launch, run, start or show this project locally, including “open the website”, “пусни проекта” and “отвори сайта”.
---

# Launch Municipal Properties

1. Work from the repository root containing `package.json` and `scripts/k8s-up.js`. If this session already has the project's ready port forwards running, open [the login page](http://127.0.0.1:15050/login) in the requested browser and reuse them.
2. Run `npm run --silent launch` in a persistent terminal or a background task whose output you can follow. No local npm install is needed. The command needs Node.js 24, npm, a running local Docker engine, k3d and kubectl. It creates or starts the dedicated cluster, waits for the workloads and both loopback forwards, then asks the OS to open the login page.
3. Monitor the process until the readiness message or an error. Initial image pulls can take several minutes. Leave the successful process running for the user. Report the URL and how to stop forwarding with Ctrl+C. A running process alone does not establish readiness.
4. If the user names a particular browser, use `npm run --silent k8s:up` instead and open the login URL in that browser after readiness. If the system opener fails, use the available browser tool or give the ready link. Never enter credentials or act as a user as part of launching.

On a startup failure, report the specific error. Use [the deployment guide](../../../deploy/README.md) for recovery. Keep the project cluster isolated. Do not select another context, kill unrelated port owners, reset volumes, or print passwords.
