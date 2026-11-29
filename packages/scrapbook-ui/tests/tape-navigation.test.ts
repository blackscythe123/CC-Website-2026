import test from 'node:test';
import assert from 'node:assert/strict';
import {tapeDirection,tapeRackSlot} from '../src/tape-navigation';
test('the rack shows previous on the left and next on the right, including wrapping',()=>{
 assert.deepEqual([0,1,2].map(slot=>tapeRackSlot(0,4,slot).index),[3,2,1]);
 assert.deepEqual([0,1,2].map(slot=>tapeRackSlot(1,4,slot).index),[0,3,2]);
 assert.equal(tapeRackSlot(3,4,2).index,0);
 assert.deepEqual([0,1,2].map(slot=>tapeRackSlot(0,2,slot).visible),[false,false,true]);
 assert.deepEqual([0,1,2].map(slot=>tapeRackSlot(0,1,slot).visible),[false,false,false]);
});
test('swap motion follows the requested gesture or arrow direction even across wrapping',()=>{
 assert.equal(tapeDirection(3,4,4,1),1);
 assert.equal(tapeDirection(0,-1,4,-1),-1);
 assert.equal(tapeDirection(0,1,2,1),1);
 assert.equal(tapeDirection(0,-1,2,-1),-1);
 assert.equal(tapeDirection(0,3,4),-1);
 assert.equal(tapeDirection(3,0,4),1);
});
