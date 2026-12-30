import { exchange } from '../lib/exchange.mjs';

// Azure runs a file's only export, so nothing else may be exported from here.
export default async function (context, request) {
  context.res = await exchange(request.body?.code);
}
