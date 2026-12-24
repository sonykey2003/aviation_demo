import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import mysql, { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { config } from "../config";

const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS members (
    member_id VARCHAR(10) PRIMARY KEY,
    title VARCHAR(5) NOT NULL,
    first_name VARCHAR(60) NOT NULL,
    last_name VARCHAR(60) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(200) NOT NULL,
    tier VARCHAR(12) NOT NULL,
    miles_balance INT NOT NULL,
    tier_miles INT NOT NULL,
    member_since DATE NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS miles_activity (
    activity_id VARCHAR(26) PRIMARY KEY,
    member_id VARCHAR(10) NOT NULL,
    activity_date DATETIME(3) NOT NULL,
    type VARCHAR(12) NOT NULL,
    description VARCHAR(200) NOT NULL,
    miles INT NOT NULL,
    pnr CHAR(6) NULL,
    INDEX ix_activity_member_date (member_id, activity_date)
  )`,
  `CREATE TABLE IF NOT EXISTS redemptions (
    redemption_id VARCHAR(26) PRIMARY KEY,
    member_id VARCHAR(10) NOT NULL,
    type VARCHAR(16) NOT NULL,
    pnr CHAR(6) NULL,
    miles INT NOT NULL,
    status VARCHAR(12) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    INDEX ix_redemptions_member (member_id)
  )`
];

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  public constructor() {
    this.pool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      database: config.mysql.database,
      user: config.mysql.user,
      password: config.mysql.password,
      waitForConnections: true,
      connectionLimit: 10,
      decimalNumbers: true
    });
  }

  public async onModuleInit(): Promise<void> {
    await this.ensureSchema();
  }

  public async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  public async query<T extends RowDataPacket[]>(
    sql: string,
    values?: Array<string | number | boolean | Date | null>
  ): Promise<T> {
    const [rows] = await this.pool.query<T>(sql, values);
    return rows;
  }

  public async execute(
    sql: string,
    values?: Array<string | number | boolean | Date | null>
  ): Promise<void> {
    await this.pool.execute(sql, values);
  }

  public async transaction<T>(work: (conn: PoolConnection) => Promise<T>): Promise<T> {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await work(conn);
      await conn.commit();
      return result;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }

  public async ping(): Promise<boolean> {
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  private async ensureSchema(): Promise<void> {
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      try {
        for (const statement of SCHEMA_SQL) {
          await this.pool.query(statement);
        }
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
    throw new Error("failed to initialise loyalty schema within timeout");
  }
}
