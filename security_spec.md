# Velora Security Specification

## Data Invariants
1. **User Identity Isolation**: A user's profile (/users/{userId}) can only be read or written by the authenticated user themselves (where `userId == request.auth.uid`), unless the requesting client is the verified Administrator (`request.auth.token.email == "trendzoneshopeg@gmail.com"``).
2. **Strict Admin Permission Boundary**: Only the designated email `trendzoneshopeg@gmail.com` is granted administrative access. Users cannot specify, update, or escalate their own role to 'admin' or 'super_admin'.
3. **Immutable Logging Events**: Login events (/login_events/{eventId}) are system-logged activities. They can only be created upon login and can never be updated or deleted by any user or administrator.
4. **Isolated Notifications Desk**: Live system notifications can be written by any authenticated client logging in, but can only be read, modified (e.g., marking as read), or deleted by verified Administrators.

---

## The "Dirty Dozen" Payloads (Deny Test Cases)

Below are the 12 malicious payloads that MUST automatically fail with `PERMISSION_DENIED`:

### 1. Privilege Escalation (Self-Appointed Admin Role)
* **Target Path**: `/users/attacker_uid`
* **Payload**:
  ```json
  {
    "email": "malicious@gmail.com",
    "name": "Attacker",
    "role": "super_admin",
    "phone": "01000000000",
    "wallet": 100000,
    "points": 50000
  }
  ```
* **Reason for Denial**: User role is set as `super_admin`, violating self-assigned role prevention.

### 2. Unauthorized User Record Read (Reading private customer list)
* **Goal**: Guest or unauthorized client tries to list `/users` collection directly.
* **Reason for Denial**: Reading another customer's profile is strictly prohibited.

### 3. Hijack Wallet Balance (Injecting funds on create)
* **Target Path**: `/users/customer_uid`
* **Payload**:
  ```json
  {
    "email": "customer@gmail.com",
    "name": "Customer",
    "role": "customer",
    "phone": "01023456789",
    "wallet": 9999999,
    "points": 999999
  }
  ```
* **Reason for Denial**: Creating a profile with non-zero wallet balances is forbidden on raw client-side initialization.

### 4. Overwrite Database Logs (Altering login history)
* **Target Path**: `/login_events/some_event_id`
* **Payload (Update Operation)**:
  ```json
  {
    "email": "trendzoneshopeg@gmail.com",
    "name": "المدير العام لشركة ڤيلورا",
    "role": "super_admin",
    "timestamp": "2026-06-23T00:00:00Z"
  }
  ```
* **Reason for Denial**: `login_events` is an immutable collection; updates are forbidden.

### 5. Foreign Document ID Poisoning / Injection
* **Target Path**: `/users/JunkCharacter%$^&*`
* **Reason for Denial**: ID contains invalid characters, violating `isValidId` regex patterns.

### 6. Admin Spoofing (Creating user profile with Admin Email)
* **Target Path**: `/users/fake_admin_uid`
* **Payload**:
  ```json
  {
    "email": "trendzoneshopeg@gmail.com",
    "name": "Imposter Admin",
    "role": "customer",
    "phone": "+201507425002",
    "wallet": 0,
    "points": 0
  }
  ```
* **Reason for Denial**: Using the designated admin email on a non-admin UID is blocked from write.

### 7. Unauthorized Alert Clearing (Deleting notification desk)
* **Target Path**: `/notifications/notification_abc`
* **Operation**: `DELETE` by a Customer account
* **Reason for Denial**: Deleting alerts is reserved strictly for authorized Administrators.

### 8. Shadow Field Injection (Sending undeclared properties)
* **Target Path**: `/users/user_uid`
* **Payload**:
  ```json
  {
    "email": "customer@gmail.com",
    "name": "Customer",
    "role": "customer",
    "phone": "01023456789",
    "wallet": 0,
    "points": 0,
    "hacked_field_xyz": true
  }
  ```
* **Reason for Denial**: Keys do not match the strict schema footprint, failing key size checks.

### 9. Type Inversion Attack (Passing string as integer)
* **Target Path**: `/users/user_uid`
* **Payload**:
  ```json
  {
    "email": "customer@gmail.com",
    "name": "Customer",
    "role": "customer",
    "phone": "01023456789",
    "wallet": "one million",
    "points": 0
  }
  ```
* **Reason for Denial**: Wallet attribute value must be an integer, violating type-safety rules.

### 10. Blank Names / Zero Character ID Poisoning
* **Target Path**: `/users/user_uid`
* **Payload**:
  ```json
  {
    "email": "customer@gmail.com",
    "name": "",
    "role": "customer",
    "phone": "01023456789",
    "wallet": 0,
    "points": 0
  }
  ```
* **Reason for Denial**: String lengths must be greater than zero.

### 11. Read Block Overriding (Direct read on other private private accounts)
* **Target Path**: `/users/another_legitimate_customer_uid`
* **Operation**: `READ` by a different customer
* **Reason for Denial**: Users can only read their own document path.

### 12. Negative Balances/Denial of Wallet Attack
* **Target Path**: `/users/customer_uid`
* **Payload**:
  ```json
  {
    "email": "customer@gmail.com",
    "name": "Customer Name",
    "role": "customer",
    "phone": "01023456789",
    "wallet": -100,
    "points": -5
  }
  ```
* **Reason for Denial**: Wallet and points must be non-negative values.
