# 🏦 MRC Bank - Docker Project Report

![App Logo](MRCLogo.png)


Virtualization and containerization project carried out as part of the DEV 4.2 module (Docker).  
Complete banking application deployed with Docker Compose, composed of four independent and communicating containers.

---

## 📚 Table of Contents

1. [General Architecture](#1-general-architecture)
2. [Contents of Each Container](#2-contents-of-each-container)
3. [How Each Application Works](#3-how-each-application-works)
4. [Database Schema](#4-database-schema)
5. [Docker Compose Explanation](#5-docker-compose-explanation)
6. [Security Concepts](#6-security-concepts)
7. [Run the Project](#7-run-the-project)

---

### 🌐 Application Pages

| URL | Description |
|-----|-------------|
| `http://localhost/` | Login page |
| `http://localhost/register.html` | Registration |
| `http://localhost/dashboard.html` | Dashboard (authentication required) |
| `http://localhost/cheat.html` | Developer console (money injection, interest simulation) |
| `http://localhost/api/docs` | Interactive API documentation (Swagger UI) |

---

## 1. General Architecture

![Application Architecture](architecture.png)

The `backend_network` network is declared as `internal: true` because it is **completely isolated from the Internet**.  
Only the backend can access it from the `frontend_network`. The database is never directly reachable from outside.

---

## 2. Contents of Each Container

### `banque_postgres` - Database

**Base image:** `postgres:16-alpine`

```text
Database/
├── Dockerfile        > copies Script.sql into /docker-entrypoint-initdb.d/
└── Script.sql        > complete database schema (tables, indexes, constraints)
````

The Dockerfile copies `Script.sql` into the `docker-entrypoint-initdb.d/` folder. PostgreSQL automatically executes all `.sql` files in this folder during the **first database initialization**. The complete schema (tables, indexes, foreign key constraints) is therefore created without manual intervention.

Data is persisted through a **bind mount** to `./Database/database_volume/` on the host machine.
Unlike a named volume (managed directly by Docker), this folder is directly visible in the project tree.

---

### `banque_backend` - REST API

**Base image:** `python:3.11.9-slim` (multi-stage build)

```text
Backend/
├── Dockerfile            > multi-stage build (builder + non-root runtime)
├── requirements.txt      > Python dependencies
├── main.py               > FastAPI entry point
├── database.py           > psycopg2 connection
├── models.py             > Pydantic models (input validation)
├── auth_utils.py         > JWT creation and verification
├── interest_worker.py    > worker logic (shared)
└── routers/
    ├── auth.py           > /auth/register, /auth/login, /auth/me
    ├── accounts.py       > /accounts
    ├── transfers.py      > /transfers
    └── beneficiaries.py  > /beneficiaries
```

The Dockerfile uses a **multi-stage build**:

* **`builder` stage:** installs all Python dependencies with `pip install --user`
* **`runtime` stage:** lightweight final image, without build tools. A non-root user `appuser` is created and used to run the application.

As seen in class, this is more secure.

---

### `banque_worker` - Interest Worker - Bonus

**Base image:** same as backend (`python:3.11.9-slim`)

The worker uses the **same Dockerfile** as the backend, but its startup command is overridden in Compose:

```yaml
command: python interest_worker.py
```

It runs in the background in an infinite loop, wakes up every hour, and automatically applies interest to savings accounts.

---

### `banque_frontend` - Web Interface

**Base image:** `nginx:1.27-alpine`

```text
Frontend/
├── Dockerfile        > copies static files + Nginx config
├── nginx.conf        > server configuration and proxy to backend
├── *.html            > pages (index, dashboard, register, cheat...)
├── styles/           > CSS stylesheets
└── scripts/          > client-side JavaScript
    ├── utils/        > APIClient, validators, formatters
    └── dashboard/    > dashboard logic (accounts, transfers...)
```

Nginx has a dual role:

1. **Static file server:** serves HTML, CSS and JS files
2. **Reverse proxy:** all requests to `/api/` are redirected to `http://backend:8000/`

Thanks to the proxy, the browser never knows the backend internal address. Everything goes through port 80.

---

## 3. How Each Application Works

### Backend - FastAPI

The REST API is built with **FastAPI** and exposed on port 8000 (accessible only from the internal network through Nginx).

**Authentication:** when logging in, the backend generates a signed **JWT (JSON Web Token)** using a secret key.
This token is sent to the client and must be included in all following requests through the header:

```http
Authorization: Bearer <token>
```

The `get_current_user` dependency verifies and decodes the token for each protected request.

### Main Endpoints

| Method | Route                          | Description                        |
| ------ | ------------------------------ | ---------------------------------- |
| POST   | `/auth/register`               | User account creation              |
| POST   | `/auth/login`                  | Login, returns a JWT               |
| GET    | `/auth/me`                     | Current user information           |
| GET    | `/accounts/{user_id}`          | List of a user's accounts          |
| POST   | `/accounts`                    | Create a new bank account          |
| GET    | `/beneficiaries/{user_id}`     | Beneficiaries list                 |
| POST   | `/beneficiaries`               | Add a beneficiary                  |
| DELETE | `/beneficiaries/{id}`          | Delete a beneficiary               |
| POST   | `/transfers`                   | Perform a transfer                 |
| GET    | `/transfers/by-user/{user_id}` | All user transactions              |
| GET    | `/transfers/by-account/{id}`   | Transactions of a specific account |

### Data Validation

* **Pydantic** models automatically validate request bodies (types, required fields)
* IBAN numbers are validated with the **MOD-97 algorithm** on both frontend and backend
* Passwords are hashed with **bcrypt** (via `passlib`)

---

### Frontend - Vanilla JavaScript

The interface is fully built in HTML/CSS/JS without any framework. It communicates with the API through a centralized `APIClient` module that automatically injects the JWT token into each request.

### Available Pages

| Page             | Description                                                |
| ---------------- | ---------------------------------------------------------- |
| `index.html`     | Home / login page                                          |
| `register.html`  | Registration                                               |
| `dashboard.html` | Main dashboard                                             |
| `cheat.html`     | Development console (money injection, interest simulation) |

### Dashboard JavaScript Architecture

* `utils/api.js` - centralized HTTP client
* `utils/validators.js` - IBAN validation (MOD-97), BIC, field sanitization
* `utils/formatters.js` - formatting amounts, dates, IBAN
* `dashboard/accounts.js` - account display and selection
* `dashboard/beneficiaries.js` - beneficiary management
* `dashboard/transfers.js` - transfer form
* `dashboard/main.js` - initialization, transactions, logout

---

### Worker - Automatic Interests

The `interest_worker.py` worker is an autonomous Python process that:

1. Connects to the database at startup
2. Every **3,600 seconds (1 hour)** runs an interest cycle
3. Selects all `Livret A` and `Assurance Vie` accounts with a positive balance
4. Applies a **3% rate per cycle** on each eligible account
5. Updates the balance and inserts an `Automatic Interest` transaction into history
6. In case of connection loss, automatically tries to reconnect (max 10 attempts)

---

## 4. Database Schema

![Database UML Schema](databaseUML.png)

*Diagram recreated with PHPMyAdmin (MariaDB), therefore slight type differences for integer representation.*

### Notable Constraints

* `bank_accounts.iban` is `UNIQUE` — one IBAN can belong to only one account
* `beneficiaries(user_id, iban)` is `UNIQUE` — a user cannot save the same IBAN twice
* `transfers.amount` has a `CHECK (amount > 0)` constraint — impossible to insert a negative amount (no loans here!)
* Deleting a user cascades to accounts and beneficiaries (`ON DELETE CASCADE`)
* Deleting an account or beneficiary is blocked if referenced in a transfer (`ON DELETE RESTRICT`)
* **Indexes** are created on frequently filtered columns (`user_id`, `date_transfer`) to speed up queries

---

## 5. Docker Compose Explanation

The `docker-compose.yml` file orchestrates the four services and defines their configuration, dependencies, networks, and resources.

### Startup Order and Healthchecks

```text
banque_postgres  →  banque_backend  →  banque_frontend
                 →  banque_worker
```

Each service uses `condition: service_healthy` to wait until the previous service is fully operational.

### Networks

```yaml
networks:
  backend_network:
    internal: true
  frontend_network:
```

* Backend is on both networks
* Database is only on `backend_network`
* Worker is only on `backend_network`

### Environment Variables

Secrets (database password, JWT key) are externalized into a `.env` file.

### Bind Mount vs Named Volume

```yaml
volumes:
  - ./Database/database_volume:/var/lib/postgresql/data
```

The bind mount was chosen to directly inspect the data files and understand persistence.

### Resource Limits (Worker)

```yaml
deploy:
  resources:
    limits:
      memory: 256m
      cpus: '0.5'
```

---

## 6. Security Concepts

### Network Isolation

Two-network segmentation prevents direct database access from the frontend.

### JWT Authentication

Signed `HS256` JWT tokens valid for 24h secure protected routes.

### Password Hashing

Passwords are stored hashed with **bcrypt**.

### IBAN Validation

MOD-97 validation is performed both client-side and server-side.

### Transaction Locking

`SELECT FOR UPDATE` prevents race conditions during transfers.

### Non-root Container

Backend runs as `appuser`.

### Pinned Image Versions

* `python:3.11.9-slim`
* `nginx:1.27-alpine`
* `postgres:16-alpine`

### HTTP Security Headers

```nginx
add_header X-Frame-Options "SAMEORIGIN";
add_header X-Content-Type-Options "nosniff";
add_header X-XSS-Protection "1; mode=block";
add_header Referrer-Policy "strict-origin-when-cross-origin";
```

---

## 7. Run the Project

### Prerequisites

* Docker Desktop installed and running
* `.env` file present at project root

### Start

```bash
docker compose up --build -d
```

Application available at **[http://localhost](http://localhost)**

### Useful Commands

```bash
docker compose ps
docker compose logs -f
docker compose down
```

