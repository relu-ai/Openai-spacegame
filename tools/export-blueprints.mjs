// Optional: node tools/export-blueprints.mjs > /tmp/silent-vector-ships.json
import {shipBlueprint} from '../src/blueprints.mjs';
const classes=['recon','patrol','picket','relay','freight'];
console.log(JSON.stringify(Object.fromEntries(classes.map(type=>[type,shipBlueprint(type)]))));
