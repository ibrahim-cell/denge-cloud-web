import test from 'node:test';
import assert from 'node:assert/strict';
import {isAccountClosedCore,canUseAccountForNewTransactionsCore} from '../src/app/account-lifecycle.js';

test('a closed account remains identifiable but is unavailable for new transactions',()=>{
 const account={id:'card-1',name:'Kredi Kartı',type:'credit',status:'closed'};
 assert.equal(isAccountClosedCore(account),true);
 assert.equal(canUseAccountForNewTransactionsCore(account),false);
});

test('an open account remains available for new transactions',()=>{
 const account={id:'cash-1',name:'Nakit',type:'cash'};
 assert.equal(isAccountClosedCore(account),false);
 assert.equal(canUseAccountForNewTransactionsCore(account),true);
});

test('legacy boolean closed flag is recognized',()=>{
 const account={name:'Kredi Kartı',closed:true};
 assert.equal(isAccountClosedCore(account),true);
 assert.equal(canUseAccountForNewTransactionsCore(account),false);
});
