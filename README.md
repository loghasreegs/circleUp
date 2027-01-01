# CircleUp

Chats, groups, study rooms, business chats, calls, payments and trip planning in one website.

## Run it

On Windows, after the first setup: double-click `start-circleup.bat`.

Needs Docker Desktop.

1. Copy `.env.example` to `.env` and fill in the four secrets (long random strings).
2. `docker compose up --build -d`
3. Open http://localhost:3080. Create two accounts in two different browsers to try chats and calls.

Test a running copy: `node scripts/smoke-test.mjs http://localhost:3080` (creates throwaway users).

### Without Docker

Needs Java 17 and Node 24. Data is kept in `./data` (H2 in MySQL mode).

```
cd backend && ./mvnw package && cd ..
node scripts/run-local.mjs
cd frontend && npm install && npm run dev     # second terminal, then http://localhost:5173
```

## How it fits together

| Part | Port | Does |
|---|---|---|
| `frontend` | 3080 | React site, served by nginx, which forwards `/api` and `/ws` |
| `gateway` | 8080 | Sends each API path to its service |
| `auth-service` | 8081 | Accounts, login, JWT, people search |
| `chat-service` | 8082 | Chats, groups, invitations, live events, call signalling and history |
| `notification-service` | 8083 | Notifications |
| `payment-service` | 8084 | Payment requests and Razorpay |
| `trip-service` | 8085 | Trips, itinerary, weather (Open-Meteo) |
| `mysql` | internal | One database per service |

`backend/common` holds the JWT check and error format that all services share. Tables are SQL files in
each service's `src/main/resources/db/migration`; to change a table, add a new `V2__...sql` file.

## Real payments

Payments start in test mode: no money moves. To use Razorpay, set these in `.env` and restart:
`PAYMENTS_MODE=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`. Also add a webhook in the Razorpay
dashboard for `payment.captured` to `https://<your site>/api/payments/webhook` and set
`RAZORPAY_WEBHOOK_SECRET`.

Money goes to **your** Razorpay account, not to the person being paid. Passing it on to them needs
Razorpay Route (or similar) and their bank details, which is not built.

## Kubernetes

```
docker compose build
# tag and push the circleup/* images to your registry, and change the image names in deploy/kubernetes.yaml
kubectl create namespace circleup
kubectl create secret generic circleup-secrets -n circleup --from-env-file=.env
kubectl apply -f deploy/kubernetes.yaml
```

Before going public:

- Use HTTPS. Browsers block the microphone and camera on plain http (except localhost).
- Add a TURN server for calls between people behind strict firewalls: build the frontend with
  `VITE_TURN_URL`, `VITE_TURN_USER` and `VITE_TURN_PASSWORD`.
- Keep `chat-service` at one replica. It holds live connections in memory.
- Add login rate limiting, email verification and password reset. They are not built.
- Back up MySQL, or use a managed database.
