// Staging integration: UI receives authoritative snapshots plus pending local changes.
import {createChurchSession} from './church-session.mjs';
import {createSyncBridge} from './sync-bridge.mjs';
export function mountSelah({db,auth,storage,view,network=globalThis,Session=createChurchSession,Bridge=createSyncBridge}){
 let session,bridge,closed=false,scheduled=false;
 const render=()=>{if(closed||!session||!bridge)return;const state=session.getState(),pending=bridge.pending();view.render(state,pending);};
 const changed=()=>{if(closed||scheduled)return;scheduled=true;Promise.resolve().then(()=>{scheduled=false;if(!closed&&bridge){bridge.changed();render();}});};
 session=Session({db,auth,onChange:changed});
 bridge=Bridge({session,storage,onChange:s=>{if(!closed)view.status(s);}});
 const reconnect=()=>{if(!closed)bridge.changed();};
 network.addEventListener?.('online',reconnect);
 changed();
 return {select:church=>session.select(church),edit(collection,id,data,revision){const op=bridge.edit(collection,id,data,revision);render();return op;},retry:()=>bridge.flush(),discard(id){bridge.discard(id);render();},dispose(){closed=true;network.removeEventListener?.('online',reconnect);bridge.dispose();session.stop();}};
}
