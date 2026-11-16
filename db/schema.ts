import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core';
export const sessions=sqliteTable('sessions',{code:text('code').primaryKey(),state:text('state').notNull(),revision:integer('revision').notNull().default(1),createdAt:integer('created_at').notNull()});
