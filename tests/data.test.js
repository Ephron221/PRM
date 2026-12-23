import test from 'node:test'
import assert from 'node:assert/strict'
import { age } from '../frontend/src/data.ts'
test('age handles missing and birthday dates',()=>{
  assert.equal(age(''),'')
  const now=new Date()
  const today='2000-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0')
  assert.equal(age(today),String(now.getFullYear()-2000))
})
