---
title: "SSN-SNUC Bus Tracking Application"
tagline: "Built by the students, for the students, making your daily commute better."
summary: "A self-hosted bus tracking platform built to serve thousands of riders. Features parallel GPS ingestion from six providers, Redis-powered low-latency reads, intelligent caching, real-time notifications, and fully self-hosted maps and infrastructure for tracking SSN/SNUC buses."
features: ["Parallel ingestion from six independent GPS providers","Schedule-aware polling with adaptive refresh intervals","Redis-powered live location serving with ~200ms p90 latency","Lazy read-through caching for bus assignments with TTL jitter","Real-time personal and broadcast notifications","Fully self-hosted maps using OpenStreetMap, Leaflet and TileServer","Self-hosted deployment with automated monitoring and alerting","Load-tested infrastructure handling 10,000+ requests/minute"]
stack: ["Java / Spring Boot","PostgreSQL","Redis","Docker / Docker Compose","Leaflet","OpenStreetMap","TileServer","NGINX","Prometheus","Grafana","Loki","Linux / Self-hosted Infrastructure"]
url: "https://bustracker.snuchennai.edu.in/"
status: "active"
mainSite: true
---
# Bus Tracker — Architecture & Engineering

A fully self-hosted, production bus tracking platform designed to provide reliable, low-latency live bus locations to thousands of riders.

### GPS Data Ingestion
Integrates six independent vendor GPS APIs, with each provider polled concurrently on its own thread. Provider failures and slow responses are isolated, ensuring one unreliable GPS service does not affect the others.

### Intelligent Polling
Implements schedule-aware polling with adaptive refresh intervals. During morning and evening peak hours, GPS feeds refresh every 5–65 seconds, while off-peak polling reduces to 15-minute intervals. Refresh frequencies account for the rate limits and capabilities of individual GPS hardware providers.

### Redis-Powered Live Tracking
All incoming GPS data is normalised into a common format and stored in a central Redis hash, indexed by vehicle registration number. Live location requests are served directly from memory, keeping PostgreSQL completely outside the critical location-serving path. Achieves approximately **200 ms p90 response time**.

### Optimised Bus Assignment Caching
Uses lazy read-through caching for passenger bus assignments. The first request fetches the assignment from PostgreSQL and caches it in Redis for approximately one hour. Randomised TTL jitter of up to 10 minutes prevents cache stampedes caused by simultaneous expirations. Administrative changes trigger explicit cache eviction to maintain consistency.

### Real-Time Notifications
Redis-backed notification infrastructure handles broadcast announcements, exam-day notifications, and individual alternate-bus assignments, enabling fast delivery without repeatedly querying the database.

### Fully Self-Hosted Mapping
The entire mapping infrastructure is self-hosted using Leaflet, OpenStreetMap and TileServer. Map tiles are served from our own infrastructure rather than relying on external tile-hosting services.

### Deployment & Observability
Deployed on-premise at SSN/SNUC servers using Docker Compose, behind an NGINX reverse proxy. Production observability is implemented through Prometheus metrics, Grafana dashboards and Loki log aggregation, with automated notifications to the engineering team when errors arise.

### Performance
The infrastructure has been load-tested to handle **10,000+ requests per minute**, with an emphasis on independent service components, efficient in-memory reads, and predictable performance under concurrent rider traffic.
