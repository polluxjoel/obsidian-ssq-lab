import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchHistory, parseStrict, prizeRank} from '../public/history-compare.mjs';

const publicHistory = JSON.parse(readFileSync(new URL('../public/data/history-draws-2024-2026.json', import.meta.url), 'utf8'));
const make = (issue, date, red, blue) => ({issue, date, red, blue});
const pick = {red: [1,2,3,4,5,6], blue: 12};
const catalogOf = draws => ({count: draws.length, from: draws.map(d=>d.date).sort()[0], to: draws.map(d=>d.date).sort().at(-1), draws});

test('strictly parses legal single entries with numeric or padded tokens, preserving input arrays', () => {
  const input = {red:[6,3,4,1,5,2], blue:12};
  for (const raw of [input, '06 05 04 03 02 01 + 12', '01，02，03，04，05，06＋１２', '01 02 03 04 05 06 12']) {
    assert.deepEqual(parseStrict(raw), pick);
  }
  assert.deepEqual(input.red, [6,3,4,1,5,2]);
  for (const bad of [null, '01 02 03 04 05 05 + 12', '01 02 03 04 05 34 + 12',
      '01 02 03 04 05 06 + 17', 'text 01 02 03 04 05 06 + 12', '01 02 03 04 05 06 ++ 12',
      '01 02 03 04 05 06 + 12,13', {red:[1,2,3,4,5,null], blue:12}, {red:[1,2,3,4,5,6,7], blue:12}]) {
    assert.equal(parseStrict(bad), null, String(bad));
  }
});

test('every red-count / blue-match combination yields the basic highest prize (or none)', () => {
  // Index by the number of matching red balls.
  const missesBlue = [null,null,null,null,5,4,2];
  const hitsBlue = [6,6,6,5,4,3,1];
  for (let m=0;m<=6;m++) {
    assert.equal(prizeRank(m, false), missesBlue[m]);
    assert.equal(prizeRank(m, true), hitsBlue[m]);
  }
  assert.equal(prizeRank(7, true), null);
  assert.equal(prizeRank(3, 'false'), null);
});

test('all repeat occurrences are retained, ranked first by grade then by most recent date', () => {
  const fixture = catalogOf([
    make('2024001','2024-01-02',[1,2,3,4,5,6],12),
    make('2024002','2024-01-04',[1,2,3,4,5,6],13),
    make('2024003','2024-01-07',[1,2,3,4,5,7],12),
    make('2024004','2024-01-09',[1,2,3,4,5,7],13),
    make('2024005','2024-01-11',[1,2,3,4,7,8],12),
    make('2024006','2024-01-14',[1,2,3,4,7,8],13),
    make('2024007','2024-01-16',[1,2,3,7,8,9],12),
    make('2024008','2024-01-18',[7,8,9,10,11,13],12),
    make('2024009','2024-01-21',[1,2,3,4,5,6],12),
    make('2024010','2024-01-23',[1,2,3,7,8,9],13),
  ]);
  const result = matchHistory(pick, fixture);
  assert.equal(result.exactCount, 2);
  assert.equal(result.checked, 10);
  assert.equal(result.from, '2024-01-02');
  assert.equal(result.to, '2024-01-23');
  assert.deepEqual(result.matches.map(x=>[x.issue,x.date,x.rank,x.redMatches,x.blueMatched]), [
    ['2024009','2024-01-21',1,6,true], ['2024001','2024-01-02',1,6,true],
    ['2024002','2024-01-04',2,6,false], ['2024003','2024-01-07',3,5,true],
    ['2024005','2024-01-11',4,4,true], ['2024004','2024-01-09',4,5,false],
    ['2024007','2024-01-16',5,3,true], ['2024006','2024-01-14',5,4,false],
    ['2024008','2024-01-18',6,0,true],
  ]);
});

test('distinguishes valid no-prize results from invalid input or malformed catalog', () => {
  const row=make('2024001','2024-01-02',[7,8,9,10,11,12],1);
  const valid=catalogOf([row]);
  assert.deepEqual(matchHistory(pick, valid), {matches:[],exactCount:0,checked:1,from:'2024-01-02',to:'2024-01-02'});
  assert.equal(matchHistory('malformed', valid), null);
  assert.equal(matchHistory(pick, catalogOf([row,row])), null);
  assert.equal(matchHistory(pick, {...valid, count: 2}), null);
  assert.equal(matchHistory(pick, {...valid, from:'2024-01-01'}), null);
  assert.equal(matchHistory(pick, catalogOf([{...row,date:'2024-02-31'}])), null);
});

test('offline public coverage and official endpoint fixtures', () => {
  assert.equal(publicHistory.schema, 'ssq-public-v1');
  assert.equal(publicHistory.count, 446);
  assert.equal(publicHistory.from, '2024-01-02');
  assert.equal(publicHistory.to, '2026-12-15');
  assert.equal(publicHistory.draws.filter(x=>x.issue.startsWith('2024')).length, 151);
  assert.equal(publicHistory.draws.filter(x=>x.issue.startsWith('2025')).length, 151);
  assert.equal(publicHistory.draws.filter(x=>x.issue.startsWith('2026')).length, 144);
  const first = matchHistory('03 07 16 26 27 32 + 16', publicHistory);
  assert.deepEqual(first.matches.filter(x=>x.rank===1).map(x=>[x.issue,x.date]), [['2024001','2024-01-02']]);
  const latest = matchHistory('10 13 27 30 31 32 + 08', publicHistory);
  assert.deepEqual(latest.matches.filter(x=>x.rank===1).map(x=>[x.issue,x.date]), [['2026144','2026-12-15']]);
  assert.ok(latest.matches.some(x=>x.label==='六等奖'));
});
