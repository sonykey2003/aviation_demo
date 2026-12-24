IF OBJECT_ID(N'dbo.airports') IS NULL
CREATE TABLE dbo.airports (
  code CHAR(3) NOT NULL PRIMARY KEY, name NVARCHAR(100) NOT NULL, city NVARCHAR(60) NOT NULL,
  country NVARCHAR(60) NOT NULL, region NVARCHAR(40) NOT NULL, utc_offset VARCHAR(6) NOT NULL, is_hub BIT NOT NULL DEFAULT 0);
GO
IF OBJECT_ID(N'dbo.flight_schedules') IS NULL
CREATE TABLE dbo.flight_schedules (
  flight_no VARCHAR(8) NOT NULL PRIMARY KEY, origin CHAR(3) NOT NULL, destination CHAR(3) NOT NULL,
  departure_time CHAR(5) NOT NULL,
  duration_minutes INT NOT NULL, aircraft NVARCHAR(40) NOT NULL,
  days_of_week VARCHAR(7) NOT NULL,
  terminal VARCHAR(4) NOT NULL, gate_prefix CHAR(1) NOT NULL);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_flight_schedules_route')
CREATE INDEX ix_flight_schedules_route ON dbo.flight_schedules(origin, destination);
GO
IF OBJECT_ID(N'dbo.bookings') IS NULL
CREATE TABLE dbo.bookings (
  pnr CHAR(6) NOT NULL PRIMARY KEY, status VARCHAR(12) NOT NULL,
  total_price DECIMAL(10,2) NOT NULL, currency CHAR(3) NOT NULL DEFAULT 'SGD',
  miles_used INT NOT NULL DEFAULT 0, miles_earned INT NOT NULL DEFAULT 0,
  payment_method VARCHAR(10) NOT NULL, card_last4 CHAR(4) NULL, payment_member_id VARCHAR(10) NULL,
  contact_email NVARCHAR(120) NOT NULL, contact_phone NVARCHAR(40) NULL,
  lead_member_id VARCHAR(10) NULL, channel VARCHAR(10) NOT NULL, service_version VARCHAR(20) NOT NULL,
  created_at DATETIME2(3) NOT NULL, updated_at DATETIME2(3) NOT NULL);
GO
IF OBJECT_ID(N'dbo.booking_segments') IS NULL
CREATE TABLE dbo.booking_segments (
  pnr CHAR(6) NOT NULL, segment_id CHAR(2) NOT NULL, flight_no VARCHAR(8) NOT NULL, flight_date DATE NOT NULL,
  origin CHAR(3) NOT NULL, destination CHAR(3) NOT NULL, departure_local VARCHAR(25) NOT NULL, arrival_local VARCHAR(25) NOT NULL,
  duration_minutes INT NOT NULL, aircraft NVARCHAR(40) NOT NULL, terminal VARCHAR(4) NOT NULL,
  cabin VARCHAR(16) NOT NULL, fare_family VARCHAR(10) NOT NULL, unit_price DECIMAL(10,2) NOT NULL, miles_required INT NULL,
  CONSTRAINT pk_booking_segments PRIMARY KEY (pnr, segment_id));
GO
IF OBJECT_ID(N'dbo.booking_passengers') IS NULL
CREATE TABLE dbo.booking_passengers (
  pnr CHAR(6) NOT NULL, passenger_id VARCHAR(3) NOT NULL, pax_type VARCHAR(8) NOT NULL, title VARCHAR(5) NOT NULL,
  first_name NVARCHAR(60) NOT NULL, last_name NVARCHAR(60) NOT NULL, date_of_birth DATE NULL, member_id VARCHAR(10) NULL,
  seat VARCHAR(4) NULL, checked_in BIT NOT NULL DEFAULT 0, checked_in_at DATETIME2(3) NULL,
  CONSTRAINT pk_booking_passengers PRIMARY KEY (pnr, passenger_id));
GO

