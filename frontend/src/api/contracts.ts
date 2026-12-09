import type { components } from "./generated";

type Schemas = components["schemas"];
export type Transaction = Schemas["TransactionResponse"];
export type TransactionInput = Schemas["TransactionCreate"];
export type TransactionList = Schemas["TransactionList"];
export type CreationStatus = Schemas["CreationStatus"];
export type Dashboard = Schemas["DashboardResponse"];
export type Comparison = Schemas["ComparisonResponse"];
export type CategorySpending = Schemas["CategorySpending"];
export type AssistantResponse = Schemas["AssistantResponse"];
export type ToolResult = Schemas["ToolResult"];
export type ParseResponse = Schemas["ParseResponse"];
export type CalendarContext = Schemas["CalendarResponse"];
