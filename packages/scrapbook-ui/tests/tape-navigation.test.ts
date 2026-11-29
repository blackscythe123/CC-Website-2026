import test from 'node:test';
import assert from 'node:assert/strict';
import {tapeDirection,tapeRackSlot,tapeRackPose,returningTapeSlot,TAPE_RACK_WIDTH} from '../src/tape-navigation';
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

test('returning tapes use the exact resting pose of their new slot and fit inside its walls',()=>{
 assert.equal(returningTapeSlot(0,1,4,0),0);
 assert.equal(returningTapeSlot(1,0,4,2),2);
 assert.equal(returningTapeSlot(0,2,4,0),1);
 for(const slot of [0,1,2]){const pose=tapeRackPose(slot);assert.ok(Math.abs(pose.x)+3.85*pose.scale/2<TAPE_RACK_WIDTH/2-.1);assert.ok(Math.abs(pose.y-2.4*pose.scale/2-(-1.295))<.02);}
});
