CREATE TABLE "chat_usage" (
	"day" date NOT NULL,
	"who" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "chat_usage_day_who_pk" PRIMARY KEY("day","who")
);
