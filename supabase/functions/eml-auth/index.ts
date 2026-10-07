import {Backend,config} from '../_shared/backend.ts';
import {handler} from './handler.ts';
Deno.serve(handler(new Backend(config())));
