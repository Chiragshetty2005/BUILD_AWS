# Campus Lost & Found Management System

A serverless web application built on AWS to help college students report lost or found belongings, search campus items in one place, and let authorised organisers verify item handovers with a collection audit trail.

**Live Application:** [https://d2p3f0huycvfzk.cloudfront.net](https://d2p3f0huycvfzk.cloudfront.net)

**Video Walkthrough:** [https://youtu.be/z8WebKKRfiM](https://youtu.be/z8WebKKRfiM)

---

## Problem Statement

When students lose or find personal items on a college campus—such as ID cards, chargers, keys, wallets, or books—there is usually no single system to track them. People rely on notice boards, word of mouth, or scattered group chats, which leads to:

- Lost reports and found items never getting matched to each other.
- Unclear item descriptions without photos or exact locations.
- No proper record of who picked up an item or which staff member handed it over.

---

## Our Solution

The **Campus Lost & Found Management System** provides a central web portal where anyone on campus can report lost or found items and browse current listings. To keep handovers accountable, only authorised organisers signed in through Amazon Cognito can mark a found item as collected, recording the claimant's name, the organiser's verified identity, and the timestamp in a collection history table.

---

## Key Features

- **Dashboard with Item Statistics:** Shows counts for total, lost, found, and collected items, along with item cards and status badges.
- **Report Lost Items:** Public form to submit item name, category, description, location, date, and an optional photo.
- **Report Found Items:** Public form to log recovered belongings with location details and photo upload.
- **Upload Item Photographs:** Supports JPG, PNG, and WebP images up to 5 MB via drag-and-drop or file selection.
- **Search and Filter Items:** Filter listings by item name/description search, category, report type (`LOST` / `FOUND`), and collection status (`PENDING` / `COLLECTED`). Resolved lost items whose matching found item has been collected are automatically hidden from the active list.
- **View Item Details:** Clicking any card opens a detail modal showing the photo, category, location, report date, item ID, and collection details if already returned.
- **User Authentication:** Organisers sign in with Amazon Cognito (`USER_PASSWORD_AUTH`) and must belong to the `Organisers` group.
- **Organiser-Only Collection Confirmation:** Logged-in organisers see an Organiser Panel separating pending found items (ready for handover) from pending lost reports, and can confirm collection for `FOUND` items with a confirmation prompt.
- **Collection History and Tracking:** Displays an audit table of completed handovers. Unauthenticated visitors see redacted claimant names and organiser IDs, while signed-in organisers see full details.
- **Responsive Interface:** Adapts cleanly across desktop, tablet, and mobile screens.

---

## AWS Architecture

The frontend is a static HTML, CSS, and JavaScript single-page application hosted in Amazon S3 and served globally through Amazon CloudFront. Data requests go through Amazon API Gateway to Python AWS Lambda functions, which read and write item and audit records in Amazon DynamoDB and generate short-lived pre-signed URLs for private image storage in Amazon S3. Organisers authenticate directly with Amazon Cognito, and Lambda execution logs are captured in Amazon CloudWatch.

```mermaid
flowchart TB
    Browser["User / Organiser Browser"]

    subgraph Frontend ["Frontend Delivery"]
        CF["Amazon CloudFront"]
        S3Web["Amazon S3 (Static Frontend)"]
    end

    subgraph AuthLayer ["Authentication"]
        Cognito["Amazon Cognito (User Pool + Organisers Group)"]
    end

    subgraph Backend ["Serverless API & Storage"]
        APIGW["Amazon API Gateway"]
        Lambda["AWS Lambda (Python)"]
        DDBItems["Amazon DynamoDB (CampusLostFoundItems)"]
        DDBHistory["Amazon DynamoDB (CampusLostFoundHistory)"]
        S3Img["Amazon S3 (Private Item Images)"]
        CW["Amazon CloudWatch (Logs)"]
    end

    Browser -->|HTTPS| CF
    CF --> S3Web
    Browser <-->|Sign-in & JWT ID Token| Cognito
    Browser -->|REST API + ID Token| APIGW
    Browser -->|Pre-signed POST / GET| S3Img
    APIGW --> Lambda
    Lambda --> DDBItems
    Lambda --> DDBHistory
    Lambda -->|Generate Pre-signed URLs| S3Img
    Lambda --> CW
```

---

## How the Application Works

1. **Open the App:** A student or organiser opens the web app through CloudFront. No login is required to browse items or submit a report.
2. **Browse and Search:** The dashboard fetches items from API Gateway (`GET /items`), displays summary statistics, and resolves any attached image keys into temporary pre-signed S3 download URLs (`GET /images/{imageKey}`).
3. **Report a Lost or Found Item:** A student fills out the Report Lost or Report Found form.
4. **Upload Photo (Optional):** If a photo is attached, the browser requests a pre-signed S3 POST policy (`POST /upload-url`) and uploads the image directly to the private S3 bucket.
5. **Save Item Record:** The frontend sends the item details and `imageKey` to `POST /items`, and the `create_item` Lambda saves the record in DynamoDB with `collectionStatus` set to `PENDING`.
6. **Organiser Sign-In:** An authorised organiser opens the Organiser tab and signs in with Amazon Cognito. The app verifies that the user belongs to the `Organisers` group and stores the Cognito ID token.
7. **Verify Collection:** In the Organiser Panel, the organiser opens a pending `FOUND` item, enters the claimant's name, and confirms handover (`POST /items/{itemId}/collect`).
8. **Atomic Update & Audit Log:** The `confirm_collection` Lambda verifies the Cognito token and `Organisers` group, derives the organiser's name and ID from the token claims, and uses a DynamoDB transaction (`TransactWriteItems`) to mark the item `COLLECTED` and write a matching record to the collection history table.

---

## AWS Services Used

| AWS Service | Purpose in This Project |
| --- | --- |
| **Amazon S3** | Hosts static frontend files and privately stores uploaded item photographs. |
| **Amazon CloudFront** | Delivers the frontend application over HTTPS. |
| **Amazon Cognito** | Authenticates organisers and enforces `Organisers` group membership using JWT tokens. |
| **Amazon API Gateway** | Exposes REST endpoints and routes requests to Lambda with Cognito authorisation on protected actions. |
| **AWS Lambda** | Runs Python backend handlers for items, uploads, image URLs, collection verification, and history. |
| **Amazon DynamoDB** | Stores item reports (`CampusLostFoundItems`) and collection audit records (`CampusLostFoundHistory`). |
| **Amazon CloudWatch** | Stores Lambda execution logs and errors for monitoring and debugging. |

---

## Live Application

- **Live URL:** [https://d2p3f0huycvfzk.cloudfront.net](https://d2p3f0huycvfzk.cloudfront.net)
- **Video Walkthrough:** [https://youtu.be/z8WebKKRfiM](https://youtu.be/z8WebKKRfiM)

Students can browse the dashboard, search items, view collection history, and submit lost or found reports directly without logging in.

For hackathon evaluation of the **Organiser Panel**, the Organiser Login page displays the demo organiser account configured in Cognito:

- **Email:** `ghostogm549@gmail.com`
- **Password:** `Demo@1234`

---

## Screenshots

### Dashboard
![Campus Lost & Found Dashboard](screenshots/dashboard.png)

### Report a Lost Item
![Report Lost Item Form](screenshots/report-lost.png)

### Report a Found Item
![Report Found Item Form](screenshots/report-found.png)

### Collection History (Public Redacted View)
![Collection History Table](screenshots/collection-history.png)

---

## Project Structures

```text
.
├── index.html                                   # Single-page app layout, forms, and detail modal
├── server.js                                    # Simple Node.js static server for local testing
├── README.md                                    # Project documentation
├── css/
│   ├── styles.css                               # Core styles, theme variables, and page layouts
│   ├── components.css                           # Cards, badges, modals, toasts, and form controls
│   └── responsive.css                           # Tablet and mobile breakpoints
├── js/
│   ├── config.js                                # App constants and LOCAL / AWS mode detection
│   ├── env.example.js                           # Template for AWS environment config (copy to js/env.js)
│   ├── data-adapter.js                          # Data layer interface and LocalAdapter fallback
│   ├── aws-adapter.js                           # API Gateway + S3 pre-signed URL client
│   ├── demo-data.js                             # Sample items for local fallback mode
│   ├── auth.js                                  # Amazon Cognito authentication & group verification
│   └── app.js                                   # UI controller, routing, filters, and modal logic
├── lambda/
│   ├── get_items/lambda_function.py             # GET /items — list, filter, and search items
│   ├── get_item/lambda_function.py              # GET /items/{itemId} — fetch single item
│   ├── create_item/lambda_function.py           # POST /items — validate, sanitise, and store report
│   ├── get_upload_url/lambda_function.py        # POST /upload-url — generate S3 pre-signed POST
│   ├── get_image_url/lambda_function.py         # GET /images/{imageKey} — generate S3 pre-signed GET
│   ├── confirm_collection/lambda_function.py    # POST /items/{itemId}/collect — verify handover
│   └── get_collection_history/lambda_function.py # GET /collection_history — full or redacted history
├── docs/
│   ├── AWS_DEPLOYMENT_GUIDE.md                  # Database reference notes
│   └── VIVA_QUESTIONS.md                        # Project Q&A notes
├── screenshots/
│   ├── dashboard.png                            # Live dashboard view
│   ├── report-lost.png                          # Report Lost Item form
│   ├── report-found.png                         # Report Found Item form
│   └── collection-history.png                   # Public redacted collection history
└── tests/
    ├── test_aws_adapter.js                      # Node unit tests for AwsAdapter (mocked fetch)
    └── test_lambdas.py                          # Pytest unit tests for Lambda handlers (mocked boto3)
```

---

## Security and Data Handling

The project includes several basic cloud security practices suited for a student prototype:

- **Private S3 Image Storage:** Item images are kept in a private S3 bucket (with Block Public Access intended on the bucket) rather than making objects public.
- **Pre-Signed URLs:** `get_upload_url` generates a 5-minute pre-signed POST restricted to `image/jpeg`, `image/png`, and `image/webp` and a 1 byte to 5 MB size range. `get_image_url` issues 15-minute pre-signed download URLs.
- **Cognito Authentication & Group Check:** Collection confirmation requires a valid Cognito JWT ID token, and both the frontend (`Auth.isOrganiser()`) and `confirm_collection` Lambda verify membership in the `Organisers` group. Organiser name and ID are read from token claims rather than form input.
- **Atomic Duplicate Prevention:** `confirm_collection` uses DynamoDB `TransactWriteItems` with `ConditionExpression: collectionStatus = :pending` so an already-collected item cannot be collected twice (`409 Conflict`).
- **History Redaction & Input Sanitisation:** Unauthenticated requests to `get_collection_history` receive redacted claimant names and organiser IDs with organiser emails removed. `create_item` and `confirm_collection` strip HTML tags and limit field lengths.
- **IAM Permissions:** Each Lambda function relies on its IAM execution role to access only the required DynamoDB tables and S3 bucket operations.

*Note: This is a student hackathon project and is not hardened for full production use (for example, CORS is open via `*` and public reporting endpoints do not require user accounts or rate limiting).*

---

## Testings

The following end-to-end features have been tested against the deployed AWS environment:

- Organiser login using Amazon Cognito.
- Retrieving and filtering items from Amazon DynamoDB.
- Creating new lost and found item reports.
- Uploading item photographs to S3 and displaying them through pre-signed URLs.
- Organiser collection confirmation and duplicate-collection protection.
- Viewing collection history records (both redacted public view and full organiser view).
- Accessing the live application over HTTPS through CloudFront.

Local unit test scripts are also included under `tests/` (`tests/test_lambdas.py` using mocked `boto3` and `tests/test_aws_adapter.js` using mocked `fetch`).

---

## Running the Project

To run the frontend locally:

1. Serve the project folder over HTTP (do not open `index.html` directly via `file://`):
   ```bash
   node server.js
   ```
   Then open `http://localhost:8000` in your browser (or use `python -m http.server 8080`).

2. **Connect to AWS (Optional):**
   - Copy `js/env.example.js` to `js/env.js` (`js/env.js` is git-ignored so environment settings are not committed).
   - Fill in `apiBaseUrl`, `cognitoUserPoolId`, `cognitoClientId`, `region`, and `s3Bucket` in `window.__AWS_CONFIG__`.
   - `index.html` already loads `js/env.js` before `js/config.js`, so refreshing the page activates AWS mode automatically.
   - Do not place AWS IAM access keys or secret keys in `js/env.js` or any browser JavaScript file.

*Note: Without `js/env.js`, the dashboard falls back to in-memory sample items from `js/demo-data.js`, while organiser sign-in in `js/auth.js` requires Cognito configuration.*

---

## Future Improvements

These features are **not implemented yet** and are planned as future enhancements:

- **Email Notifications:** Notify students via Amazon SES or SNS when a newly found item matches an active lost report.
- **Better Search and Matching:** Automatic similarity matching between lost and found descriptions, locations, and categories.
- **Expanded Organiser Management:** Admin tools to onboard/manage campus staff accounts, shifts, and collection desks.
- **Reporting and Analytics:** Monthly recovery rates, category trends, and exportable audit reports for campus administration.

---

## Project Purpose

This project was built to replace informal and scattered campus lost-and-found communication with a structured, easy-to-use system. By combining quick public reporting with verified organiser handovers on AWS, it helps students recover lost belongings faster while giving campus staff a clear record of every returned item.
