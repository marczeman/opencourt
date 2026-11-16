import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function localDatabase(filename=':memory:'){
 const db=new DatabaseSync(filename);db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)');
 for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
  if(!db.prepare('SELECT name FROM _migrations WHERE name = ?').get(name)){db.exec('BEGIN');try{db.exec(readFileSync(`drizzle/${name}`,'utf8'));db.prepare('INSERT INTO _migrations(name) VALUES(?)').run(name);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}
 }
 return{raw:db,prepare(sql){let values=[];return{bind(...args){values=args;return this;},async first(){return db.prepare(sql).get(...values)||null;},async run(){const r=db.prepare(sql).run(...values);return{meta:{changes:Number(r.changes)}};}};}};
}
