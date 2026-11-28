# Pharma Map API contract (v0, PROPOSED: backend partner to confirm)

Base: `/api/v1`. JSON. camelCase. Dates `YYYY-MM-DD`; timestamps ISO 8601 UTC.
Auth: `Authorization: Bearer <token>`. The server derives permitted facilities from the token.

## Envelopes
Success: `{ "data": ..., "meta": { "page": 1, "pageSize": 20, "total": 0 } }` (meta on lists only)
Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": { "quantity": "Must be above 0" } } }`

## Endpoints (NEW = not in the PRD)
| Stage | Method and path | Request | `data` |
|---|---|---|---|
| 1 | POST /auth/login | email, password | token, user{id,name,facilities[{facilityId,name,role}]} |
| 1 | GET /auth/me | | user |
| 1 | GET /medicines?search= | | Medicine[] |
| 1 | POST /medicines | genericName, brand, strength, dosageForm, unit, productCode? | Medicine |
| 1 | POST /inventory/batches | facilityId, medicineId, batchNumber, quantity, expiryDate, unitCost? | Batch |
| 2 | GET /inventory?facilityId= | | Batch[] (with medicineName, status, usableQuantity) |
| 2 | NEW GET /inventory/batches/:id | | Batch + transactions[] |
| 2 | POST /inventory/batches/:id/transactions | type, quantityDelta, reason, reference? | Transaction + updated Batch |
| 0 | GET /inventory/alerts?facilityId= | | see below |
| 3 | GET /procurement/recommendations?facilityId= | | medicineId, name, usableStock, minStock, targetStock, incomingQuantity, averageDailyConsumption (null if unknown), suggestedQuantity, explanation |
| 3 | NEW GET /procurement/requests?facilityId= | | PurchaseOrder[] |
| 3 | POST /procurement/requests | facilityId, medicineId, quantity, supplier, expectedDate? | PurchaseOrder |
| 3 | PATCH /procurement/:id/status | status, quantity?, receivedQuantity? | PurchaseOrder |
| 3 | GET /discovery/medicines?search= | | Medicine[] (public) |
| 3 | GET /discovery/facilities?medicineId=&lat=&lng= | | facilityId, name, type, address, phone (NEW), distanceKm?, availability, lastUpdatedAt, isStale |
| 4 | GET /appointment-slots?facilityId= | | Slot[] (with remaining) |
| 4 | POST /appointment-slots | facilityId, providerId, service, startsAt, endsAt, capacity | Slot |
| 4 | POST /appointments | slotId, patientName, patientPhone | reference, status |
| 4 | NEW GET /appointments?facilityId=&date= | | Appointment[] |
| 4 | PATCH /appointments/:id/status | status | Appointment |

## GET /inventory/alerts
`{ trackedMedicines, lowStock: [{medicineId,name,unit,minStock,usableQuantity}],
expiring: [{batchId,batchNumber,medicineName,quantity,expiryDate,daysToExpiry}], expired: [same], lastUpdatedAt }`

## Proposed values (confirm)
- Roles: admin, facility_manager, stock_officer, procurement_officer, provider (patients search and book without login)
- Transaction types: received, dispensed, adjusted, damaged, expired, transferred
- Batch status: available, quarantined, expired, depleted
- Order status: pending, approved, rejected, deferred, ordered, partially_received, received
- Appointment status: pending, confirmed, cancelled, completed, no_show
- availability: in_stock, low_stock, out_of_stock, unconfirmed

## Stage 2 shapes (proposed)
Batch: `{ id, facilityId, medicineId, medicineName, unit, batchNumber, quantity, usableQuantity, expiryDate, daysToExpiry, status, unitCost? }`
Transaction: `{ id, batchId, type, quantityDelta, reason, reference, actor, createdAt }`
Alert batches also carry `value` (quantity x unitCost, or null).

Server rules the screens assume: reason required on every change; quantity never below 0; no receive, dispense
or transfer on expired batches; `actor` comes from the token, never from the request body.

## Stage 3 notes (proposed)
Recommendations also carry: unit, reorderPoint, daysOfStock, nearExpiryQuantity, needsReview, openRequests.
Consumption = dispensed units in the last 30 days / 30. null means insufficient data.
Incoming = unreceived quantity on ordered and partially_received orders.
PurchaseOrder: `{ id, facilityId, medicineId, medicineName, unit, quantity, receivedQuantity, supplier, status, expectedDate?, note, nextStatuses[] }` (one medicine per order in the MVP).
PATCH body: `{ status, quantity? (on approval), receivedQuantity? (this delivery only), note? (required to reject or defer) }`
Marking an order received does NOT create stock: staff record the batch with POST /inventory/batches.
Discovery is public, also accepts `type=`, and returns no quantities. phone may be null. isStale = no update for 48 hours (confirm).
Corrections (proposed, not built): transaction fields `correctsTransactionId`, `reviewStatus`.
