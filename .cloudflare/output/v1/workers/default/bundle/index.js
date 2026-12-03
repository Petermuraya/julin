import { connect } from "cloudflare:sockets";
var HTTPException = class extends Error {
  res;
  status;
  /**
  * Creates an instance of `HTTPException`.
  * @param status - HTTP status code for the exception. Defaults to 500.
  * @param options - Additional options for the exception.
  */
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  /**
  * Returns the response object associated with the exception.
  * If a response object is not provided, a new response is created with the error message and status code.
  * @returns The response object.
  */
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};
const GET_MATCH_RESULT = /* @__PURE__ */ Symbol();
const bufferToFormData = (arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
};
const MAX_NESTED_OBJECTS = 1e4;
const isRawRequest = (request) => "headers" in request;
const parseBody = async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all: all2 = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all: all2,
    dot
  });
  return {};
};
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
const handleParsingAllValues = (form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
};
const handleParsingNestedValues = (form, key, value, state) => {
  if (/(?:^|\.)(?:__proto__|constructor\.prototype)\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
};
const throwNestingLimitExceeded = () => {
  throw new Error("Nesting limit exceeded");
};
const splitPath = (path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
};
const splitRoutingPath = (routePath2) => {
  const { groups, path } = extractGroupsFromPath(routePath2);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
};
const extractGroupsFromPath = (path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path
  };
};
const replaceGroupMarks = (paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
};
const patternCache = {};
const getPattern = (label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey,
        match2[1],
        new RegExp(`^(?:${match2[2]})(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^(?:${match2[2]})$`)
      ];
      else patternCache[cacheKey] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey];
  }
  return null;
};
const tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder(match2);
      } catch {
        return match2;
      }
    });
  }
};
const decodeURIWithPreservedPercent = (value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value);
const getPath = (request) => {
  const url = request.url;
  const start = url.charCodeAt(0) === 47 ? 0 : url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
};
const getPathNoStrict = (request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
};
const mergePath = (base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
};
const checkOptionalParameter = (path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
};
const tryDecodeURIComponent = (str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str;
const _decodeURI = (value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
};
const _getQueryParam = (url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
};
const getQueryParam = _getQueryParam;
const getQueryParams = (url, key) => {
  return _getQueryParam(url, key, true);
};
const decodeURIComponent_ = decodeURIComponent;
var HonoRequest = class {
  /**
  * `.raw` can get the raw Request object.
  *
  * @see {@link https://hono.dev/docs/api/request#raw}
  *
  * @example
  * ```ts
  * // For Cloudflare Workers
  * app.post('/', async (c) => {
  *   const metadata = c.req.raw.cf?.hostMetadata?
  *   ...
  * })
  * ```
  */
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  /**
  * `.path` can get the pathname of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#path}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const pathname = c.req.path // `/about/me`
  * })
  * ```
  */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = (key) => {
    const { bodyCache, raw } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) return cachedBody;
    for (const anyCachedKey in bodyCache) return bodyCache[anyCachedKey].then((body) => {
      if (anyCachedKey === "json") body = JSON.stringify(body);
      const contentType = anyCachedKey === "formData" ? void 0 : raw.headers.get("content-type");
      return new Response(body, { headers: contentType ? { "Content-Type": contentType } : void 0 })[key]();
    });
    return bodyCache[key] = raw[key]();
  };
  /**
  * `.json()` can parse Request body of type `application/json`
  *
  * @see {@link https://hono.dev/docs/api/request#json}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.json()
  * })
  * ```
  */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
  * `.text()` can parse Request body of type `text/plain`
  *
  * @see {@link https://hono.dev/docs/api/request#text}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.text()
  * })
  * ```
  */
  text() {
    return this.#cachedBody("text");
  }
  /**
  * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
  *
  * @see {@link https://hono.dev/docs/api/request#arraybuffer}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.arrayBuffer()
  * })
  * ```
  */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
  * `.bytes()` parses the request body as a `Uint8Array`.
  *
  * @see {@link https://hono.dev/docs/api/request#bytes}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.bytes()
  * })
  * ```
  */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
  * Parses the request body as a `Blob`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.blob();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#blob
  */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
  * Parses the request body as `FormData`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.formData();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#formdata
  */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
  * Adds validated data to the request.
  *
  * @param target - The target of the validation.
  * @param data - The validated data to add.
  */
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
  * `.url` can get the request url strings.
  *
  * @see {@link https://hono.dev/docs/api/request#url}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const url = c.req.url // `http://localhost:8787/about/me`
  *   ...
  * })
  * ```
  */
  get url() {
    return this.raw.url;
  }
  /**
  * `.method` can get the method name of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#method}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const method = c.req.method // `GET`
  * })
  * ```
  */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
  * `.matchedRoutes` can return a matched route in the handler
  *
  * @deprecated
  *
  * Use matchedRoutes helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#matchedroutes}
  *
  * @example
  * ```ts
  * app.use('*', async function logger(c, next) {
  *   await next()
  *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
  *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
  *     console.log(
  *       method,
  *       ' ',
  *       path,
  *       ' '.repeat(Math.max(10 - path.length, 0)),
  *       name,
  *       i === c.req.routeIndex ? '<- respond from here' : ''
  *     )
  *   })
  * })
  * ```
  */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
  * `.routePath` can retrieve the path registered within the handler
  *
  * @deprecated
  *
  * Use routePath helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#routepath}
  *
  * @example
  * ```ts
  * app.get('/posts/:id', (c) => {
  *   return c.json({ path: c.req.routePath })
  * })
  * ```
  */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};
const HtmlEscapedCallbackPhase = {
  Stringify: 1
};
const resolveCallback = async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) str = str.toString();
    if (str instanceof Promise) str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) return Promise.resolve(str);
  if (buffer) buffer[0] += str;
  else buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))).then(() => buffer[0]));
  return resStr;
};
const TEXT_PLAIN = "text/plain; charset=UTF-8";
const setDefaultContentType = (contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
};
const createResponseInstance = (body, init) => new Response(body, init);
var Context = class {
  #rawRequest;
  #req;
  /**
  * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
  *
  * @see {@link https://hono.dev/docs/api/context#env}
  *
  * @example
  * ```ts
  * // Environment object for Cloudflare Workers
  * app.get('*', async c => {
  *   const counter = c.env.COUNTER
  * })
  * ```
  */
  env = {};
  #var;
  finalized = false;
  /**
  * `.error` can get the error object from the middleware if the Handler throws an error.
  *
  * @see {@link https://hono.dev/docs/api/context#error}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   await next()
  *   if (c.error) {
  *     // do something...
  *   }
  * })
  * ```
  */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
  * Creates an instance of the Context class.
  *
  * @param req - The Request object.
  * @param options - Optional configuration options for the context.
  */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
  * `.req` is the instance of {@link HonoRequest}.
  */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#event}
  * The FetchEvent associated with the current request.
  *
  * @throws Will throw an error if the context does not have a FetchEvent.
  */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#executionctx}
  * The ExecutionContext associated with the current request.
  *
  * @throws Will throw an error if the context does not have an ExecutionContext.
  */
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#res}
  * The Response object for the current request.
  */
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  /**
  * Sets the Response object for the current request.
  *
  * @param _res - The Response object to set.
  */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
  * `.render()` can create a response within a layout.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   return c.render('Hello!')
  * })
  * ```
  */
  render = (...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  };
  /**
  * Sets the layout for the response.
  *
  * @param layout - The layout to set.
  * @returns The layout function.
  */
  setLayout = (layout) => this.#layout = layout;
  /**
  * Gets the current layout for the response.
  *
  * @returns The current layout function.
  */
  getLayout = () => this.#layout;
  /**
  * `.setRenderer()` can set the layout in the custom middleware.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```tsx
  * app.use('*', async (c, next) => {
  *   c.setRenderer((content) => {
  *     return c.html(
  *       <html>
  *         <body>
  *           <p>{content}</p>
  *         </body>
  *       </html>
  *     )
  *   })
  *   await next()
  * })
  * ```
  */
  setRenderer = (renderer) => {
    this.#renderer = renderer;
  };
  /**
  * `.header()` can set headers.
  *
  * @see {@link https://hono.dev/docs/api/context#header}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *
  *   // Append multiple headers using the append option (e.g. Vary)
  *   c.header('Vary', 'Accept-Encoding', { append: true })
  *   c.header('Vary', 'User-Agent', { append: true })
  *
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  header = (name, value, options) => {
    if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) headers.delete(name);
    else if (options?.append) headers.append(name, value);
    else headers.set(name, value);
  };
  status = (status) => {
    this.#status = status;
  };
  /**
  * `.set()` can set the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   c.set('message', 'Hono is hot!!')
  *   await next()
  * })
  * ```
  */
  set = (key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  };
  /**
  * `.get()` can use the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   const message = c.get('message')
  *   return c.text(`The message is "${message}"`)
  * })
  * ```
  */
  get = (key) => {
    return this.#var ? this.#var.get(key) : void 0;
  };
  /**
  * `.var` can access the value of a variable.
  *
  * @see {@link https://hono.dev/docs/api/context#var}
  *
  * @example
  * ```ts
  * const result = c.var.client.oneMethod()
  * ```
  */
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = (...args) => this.#newResponse(...args);
  /**
  * `.body()` can return the HTTP response.
  * You can set headers with `.header()` and set HTTP status code with `.status`.
  * This can also be set in `.text()`, `.json()` and so on.
  *
  * @see {@link https://hono.dev/docs/api/context#body}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *   // Set HTTP status code
  *   c.status(201)
  *
  *   // Return the response body
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  body = (data, arg, headers) => this.#newResponse(data, arg, headers);
  /**
  * `.text()` can render text as `Content-Type:text/plain`.
  *
  * @see {@link https://hono.dev/docs/api/context#text}
  *
  * @example
  * ```ts
  * app.get('/say', (c) => {
  *   return c.text('Hello!')
  * })
  * ```
  */
  text = (text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(text, arg, setDefaultContentType(TEXT_PLAIN, headers));
  };
  /**
  * `.json()` can render JSON as `Content-Type:application/json`.
  *
  * @see {@link https://hono.dev/docs/api/context#json}
  *
  * @example
  * ```ts
  * app.get('/api', (c) => {
  *   return c.json({ message: 'Hello!' })
  * })
  * ```
  */
  json = (object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  };
  html = (html, arg, headers) => {
    const res = (html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers));
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  };
  /**
  * `.redirect()` can Redirect, default status code is 302.
  *
  * @see {@link https://hono.dev/docs/api/context#redirect}
  *
  * @example
  * ```ts
  * app.get('/redirect', (c) => {
  *   return c.redirect('/')
  * })
  * app.get('/redirect-permanently', (c) => {
  *   return c.redirect('/', 301)
  * })
  * ```
  */
  redirect = (location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  };
  /**
  * `.notFound()` can return the Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/context#notfound}
  *
  * @example
  * ```ts
  * app.get('/notfound', (c) => {
  *   return c.notFound()
  * })
  * ```
  */
  notFound = () => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  };
};
const compose = (middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (err) {
        if (err instanceof Error && onError) {
          context.error = err;
          res = await onError(err, context);
          isError = true;
        } else throw err;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
  };
};
const matchedRoutes = (c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route);
const routePath = (c, index) => matchedRoutes(c).at(c.req.routeIndex)?.path ?? "";
const METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
const MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
};
const COMPOSED_HANDLER = "__COMPOSED_HANDLER";
const countTrailingSlashes = (path) => {
  let index = path.length;
  while (index > 0 && path.charCodeAt(index - 1) === 47) index--;
  return path.length - index;
};
const getPathPrefixLength = (c, pathPrefix, routePath2) => {
  if (!/[:*]/.test(pathPrefix)) return pathPrefix.length;
  const path = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set();
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?")) throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath2}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name)) throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath2}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path.indexOf("/", length + 1);
      length = end === -1 ? path.length : end;
    } else length += part.length + 1;
  }
  return length;
};
const createMountedRequest = (c, pathPrefix, routePath2) => {
  if (/[^/]\*$/.test(routePath2)) throw new Error(`mount(): Wildcard must follow "/" in "${routePath2}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath2);
  const path = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1) throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path.includes("%")) {
    let decoded;
    try {
      decoded = decodeURI(path);
    } catch {
    }
    if (decoded === void 0) {
      if (tryDecode(url.pathname, (value) => decodeURI(value.replace(/%25/g, "%2525"))) !== path) throw new HTTPException(400, { message: "Invalid mounted path" });
    }
  }
  return new Request(url, c.req.raw);
};
const notFoundHandler = (c) => {
  return c.text("404 Not Found", 404);
};
const errorHandler = (err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
};
var Hono$1 = class Hono {
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  /**
  * `.route()` allows grouping other Hono instance in routes.
  *
  * @see {@link https://hono.dev/docs/api/routing#grouping}
  *
  * @param {string} path - base Path
  * @param {Hono} app - other Hono instance
  * @returns {Hono} routed Hono instance
  *
  * @example
  * ```ts
  * const app = new Hono()
  * const app2 = new Hono()
  *
  * app2.get("/user", (c) => c.text("user"))
  * app.route("/api", app2) // GET /api/user
  * ```
  */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res;
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
  * `.basePath()` allows base paths to be specified.
  *
  * @see {@link https://hono.dev/docs/api/routing#base-path}
  *
  * @param {string} path - base Path
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * const api = new Hono().basePath('/api')
  * ```
  */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
  * `.onError()` handles an error and returns a customized Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#error-handling}
  *
  * @param {ErrorHandler} handler - request Handler for error
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.onError((err, c) => {
  *   console.error(`${err}`)
  *   return c.text('Custom Error Message', 500)
  * })
  * ```
  */
  onError = (handler) => {
    this.errorHandler = handler;
    return this;
  };
  /**
  * `.notFound()` allows you to customize a Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#not-found}
  *
  * @param {NotFoundHandler} handler - request handler for not-found
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.notFound((c) => {
  *   return c.text('Custom 404 Message', 404)
  * })
  * ```
  */
  notFound = (handler) => {
    this.#notFoundHandler = handler;
    return this;
  };
  /**
  * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
  *
  * @deprecated Use `mount()` from `hono/mount` instead. `.mount()` will be removed in v5.
  *
  * @see {@link https://hono.dev/docs/api/hono#mount}
  *
  * @param {string} path - base Path
  * @param {Function} applicationHandler - other Request Handler
  * @param {MountOptions} [options] - options of `.mount()`
  * @returns {Hono} mounted Hono instance
  * @throws {Error} If automatic request rewriting encounters duplicate path parameter names or an optional regular expression parameter.
  * @throws {HTTPException} With status 400 if automatic request rewriting cannot safely preserve the routed path.
  *
  * @example
  * ```ts
  * import { Router as IttyRouter } from 'itty-router'
  * import { Hono } from 'hono'
  * // Create itty-router application
  * const ittyRouter = IttyRouter()
  * // GET /itty-router/hello
  * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
  *
  * const app = new Hono()
  * app.mount('/itty-router', ittyRouter.handle)
  * ```
  *
  * @example
  * ```ts
  * const app = new Hono()
  * // Send the request to another application without modification.
  * app.mount('/app', anotherApp, {
  *   replaceRequest: (req) => req,
  * })
  * ```
  */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) replaceRequest = (request) => request;
        else replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    const defaultReplaceRequest = (c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    };
    const handler = async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
      if (res) return res;
      await next();
    };
    this.#addRoute("ALL", mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) return this.errorHandler(err, c);
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  /**
  * `.fetch()` will be entry point of your app.
  *
  * @see {@link https://hono.dev/docs/api/hono#fetch}
  *
  * @param {Request} request - request Object of request
  * @param {Env} env - env Object
  * @param {ExecutionContext} executionCtx - context of execution
  * @returns {Response | Promise<Response>} response of request
  *
  */
  fetch = (request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  };
  /**
  * `.request()` is a useful method for testing.
  * You can pass a URL or pathname to send a GET request.
  * app will return a Response object.
  * ```ts
  * test('GET /hello is ok', async () => {
  *   const res = await app.request('/hello')
  *   expect(res.status).toBe(200)
  * })
  * ```
  * @see https://hono.dev/docs/api/hono#request
  */
  request = (input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  };
  /**
  * `.fire()` automatically adds a global fetch event listener.
  * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
  * @deprecated
  * Use `fire` from `hono/service-worker` instead.
  * ```ts
  * import { Hono } from 'hono'
  * import { fire } from 'hono/service-worker'
  *
  * const app = new Hono()
  * // ...
  * fire(app)
  * ```
  * @see https://hono.dev/docs/api/hono#fire
  * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
  * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
  */
  fire = () => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  };
};
const createNullObject = () => /* @__PURE__ */ Object.create(null);
const emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = ((method2, path2) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path2];
    if (staticMatch) return staticMatch;
    const match3 = path2.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  });
  this.match = match2;
  return match2(method, path);
}
const LABEL_REG_EXP_STR = "[^/]+";
const ONLY_WILDCARD_REG_EXP_STR = "[^]*";
const TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
const PATH_ERROR = /* @__PURE__ */ Symbol();
const regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node$1 = class Node {
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node$1();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!tries[m].paths[path2]) this.#insertPath(m, path2);
      handlers[m].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards) if (p !== path && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};
var SmartRouter = class {
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};
const emptyParams = createNullObject();
let order = 0;
var Node2 = class Node3 {
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node3();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    const methodMap = createNullObject();
    methodMap[method] = {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    };
    curNode.#methods.push(methodMap);
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};
var TrieRouter = class {
  name = "TrieRouter";
  #node = new Node2();
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path]) this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};
var Hono2 = class extends Hono$1 {
  /**
  * Creates an instance of the Hono class.
  *
  * @param options - Optional configuration options for the Hono instance.
  */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};
const validCookieNameRegEx = /^[\w!#$%&'*.^`|~+-]+$/;
const relaxedCookieNameRegEx = /^[!#-:<>-[\]-~]+$/;
const validCookieValueRegEx = /^[ !#-:<-[\]-~]*$/;
const trimCookieWhitespace = (value) => {
  let start = 0;
  let end = value.length;
  while (start < end) {
    const charCode = value.charCodeAt(start);
    if (charCode !== 32 && charCode !== 9) break;
    start++;
  }
  while (end > start) {
    const charCode = value.charCodeAt(end - 1);
    if (charCode !== 32 && charCode !== 9) break;
    end--;
  }
  return start === 0 && end === value.length ? value : value.slice(start, end);
};
const parse = (cookie, name) => {
  if (name && cookie.indexOf(name) === -1) return {};
  const pairs = cookie.split(";");
  const parsedCookie = /* @__PURE__ */ Object.create(null);
  for (const pairStr of pairs) {
    const valueStartPos = pairStr.indexOf("=");
    if (valueStartPos === -1) continue;
    const cookieName = trimCookieWhitespace(pairStr.substring(0, valueStartPos));
    if (name && name !== cookieName || !relaxedCookieNameRegEx.test(cookieName) || cookieName in parsedCookie) continue;
    let cookieValue = trimCookieWhitespace(pairStr.substring(valueStartPos + 1));
    if (cookieValue.length >= 2 && cookieValue.startsWith('"') && cookieValue.endsWith('"')) cookieValue = cookieValue.slice(1, -1);
    if (validCookieValueRegEx.test(cookieValue)) {
      parsedCookie[cookieName] = tryDecodeURIComponent(cookieValue);
      if (name) break;
    }
  }
  return parsedCookie;
};
const _serialize = (name, value, opt = {}) => {
  if (!validCookieNameRegEx.test(name)) throw new Error("Invalid cookie name");
  let cookie = `${name}=${value}`;
  if (/^__secure-/i.test(name) && !opt.secure) throw new Error("__Secure- Cookie must have Secure attributes");
  if (/^__host-/i.test(name)) {
    if (!opt.secure) throw new Error("__Host- Cookie must have Secure attributes");
    if (opt.path !== "/") throw new Error('__Host- Cookie must have Path attributes with "/"');
    if (opt.domain) throw new Error("__Host- Cookie must not have Domain attributes");
  }
  for (const key of [
    "domain",
    "path",
    "sameSite",
    "priority"
  ]) if (opt[key] && /[;\r\n]/.test(opt[key])) throw new Error(`${key} must not contain ";", "\\r", or "\\n"`);
  if (opt && typeof opt.maxAge === "number" && opt.maxAge >= 0) {
    if (opt.maxAge > 3456e4) throw new Error("Cookies Max-Age SHOULD NOT be greater than 400 days (34560000 seconds) in duration.");
    cookie += `; Max-Age=${opt.maxAge | 0}`;
  }
  if (opt.domain && opt.prefix !== "host") cookie += `; Domain=${opt.domain}`;
  if (opt.path) cookie += `; Path=${opt.path}`;
  if (opt.expires) {
    if (opt.expires.getTime() - Date.now() > 3456e7) throw new Error("Cookies Expires SHOULD NOT be greater than 400 days (34560000 seconds) in the future.");
    cookie += `; Expires=${opt.expires.toUTCString()}`;
  }
  if (opt.httpOnly) cookie += "; HttpOnly";
  if (opt.secure) cookie += "; Secure";
  if (opt.sameSite) cookie += `; SameSite=${opt.sameSite.charAt(0).toUpperCase() + opt.sameSite.slice(1)}`;
  if (opt.priority) cookie += `; Priority=${opt.priority.charAt(0).toUpperCase() + opt.priority.slice(1)}`;
  if (opt.partitioned) {
    if (!opt.secure) throw new Error("Partitioned Cookie must have Secure attributes");
    cookie += "; Partitioned";
  }
  return cookie;
};
const serialize = (name, value, opt) => {
  value = encodeURIComponent(value);
  return _serialize(name, value, opt);
};
const getCookie = (c, key, prefix) => {
  const cookie = c.req.raw.headers.get("Cookie");
  {
    if (!cookie) return;
    let finalKey = key;
    if (prefix === "secure") finalKey = "__Secure-" + key;
    else if (prefix === "host") finalKey = "__Host-" + key;
    return parse(cookie, finalKey)[finalKey];
  }
};
const generateCookie = (name, value, opt) => {
  let cookie;
  if (opt?.prefix === "secure") cookie = serialize("__Secure-" + name, value, {
    path: "/",
    ...opt,
    secure: true
  });
  else if (opt?.prefix === "host") cookie = serialize("__Host-" + name, value, {
    ...opt,
    path: "/",
    secure: true,
    domain: void 0
  });
  else cookie = serialize(name, value, {
    path: "/",
    ...opt
  });
  return cookie;
};
const setCookie = (c, name, value, opt) => {
  const cookie = generateCookie(name, value, opt);
  c.header("Set-Cookie", cookie, { append: true });
};
const deleteCookie = (c, name, opt) => {
  const deletedCookie = getCookie(c, name, opt?.prefix);
  setCookie(c, name, "", {
    ...opt,
    maxAge: 0
  });
  return deletedCookie;
};
const encoder = new TextEncoder();
const EMAIL_SETTINGS_TABLE = "system_settings";
const EMAIL_SETTINGS_ID = "brevo_smtp";
const NEWSLETTER_TABLE = "newsletter_subscriptions";
const BREVO_SMTP_DEFAULTS = Object.freeze({
  host: "smtp-relay.brevo.com",
  port: 465,
  secure: true
});
function isValidEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
}
function bytesToBase64(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 32768) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
  }
  return btoa(binary);
}
function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
async function getEncryptionKey(secret, usages) {
  if (!secret || secret.length < 32) throw new Error("Email settings encryption is not configured.");
  const digest2 = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", digest2, { name: "AES-GCM" }, false, usages);
}
async function encryptSmtpPassword(password, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await getEncryptionKey(secret, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(password));
  return { password_ciphertext: bytesToBase64(new Uint8Array(ciphertext)), password_iv: bytesToBase64(iv) };
}
async function decryptSmtpPassword(settings, secret) {
  if (!settings?.password_ciphertext || !settings?.password_iv) return null;
  const key = await getEncryptionKey(secret, ["decrypt"]);
  const cleartext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(settings.password_iv) },
    key,
    base64ToBytes(settings.password_ciphertext)
  );
  return new TextDecoder().decode(cleartext);
}
function normalizeEmailSettings(body, previous = null) {
  const username = String(body?.username || "").trim();
  const senderEmail = String(body?.sender_email || "").trim().toLowerCase();
  const notificationEmail = String(body?.notification_email || "").trim().toLowerCase();
  const senderName = String(body?.sender_name || "Numero Ventures LTD").trim().replace(/[\r\n]/g, " ").slice(0, 70);
  const password = typeof body?.smtp_password === "string" ? body.smtp_password : "";
  if (!isValidEmail(username)) throw new Error("Enter the Brevo SMTP username shown in your Brevo SMTP settings.");
  if (!isValidEmail(senderEmail)) throw new Error("Enter a valid verified sender email address.");
  if (!isValidEmail(notificationEmail)) throw new Error("Enter a valid email address for contact and subscription notifications.");
  if (!senderName) throw new Error("Enter a sender name.");
  if (password && password.length > 512) throw new Error("The Brevo SMTP key is too long.");
  return {
    host: BREVO_SMTP_DEFAULTS.host,
    port: BREVO_SMTP_DEFAULTS.port,
    secure: BREVO_SMTP_DEFAULTS.secure,
    username,
    sender_email: senderEmail,
    sender_name: senderName,
    notification_email: notificationEmail,
    smtp_password: password,
    password_ciphertext: previous?.password_ciphertext || null,
    password_iv: previous?.password_iv || null
  };
}
function safeHeader(value) {
  return String(value || "").replace(/[\r\n]+/g, " ").trim();
}
function encodedHeader(value) {
  return `=?UTF-8?B?${bytesToBase64(encoder.encode(safeHeader(value)))}?=`;
}
function buildSmtpMessage({ settings, recipient, subject, text, replyTo }) {
  const body = bytesToBase64(encoder.encode(String(text || "").replace(/\r?\n/g, "\r\n"))).match(/.{1,76}/g)?.join("\r\n") || "";
  const headers = [
    `From: ${encodedHeader(settings.sender_name)} <${settings.sender_email}>`,
    `To: <${recipient}>`,
    ...isValidEmail(replyTo) ? [`Reply-To: <${replyTo}>`] : [],
    `Subject: ${encodedHeader(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
    "."
  ];
  return `${headers.join("\r\n")}\r
`;
}
const app = new Hono2();
const allowedTables = /* @__PURE__ */ new Set(["properties", "site_settings", "buyer_inquiries", "property_submissions", "contact_submissions", "site_visits", "lead_activities", "blogs", "profiles", "user_roles", "page_views", "chat_conversations", "chat_messages"]);
const publicReadable = /* @__PURE__ */ new Set(["properties", "blogs", "site_settings"]);
const publicInsert = /* @__PURE__ */ new Set(["buyer_inquiries", "property_submissions", "contact_submissions", "site_visits", "page_views", "chat_conversations", "chat_messages"]);
const staffRoles = /* @__PURE__ */ new Set(["admin", "sales_agent", "sales_manager", "marketing_manager", "listing_manager", "content_manager"]);
const rolePermissions = {
  admin: ["dashboard", "analytics", "properties", "properties:manage", "inquiries", "inquiries:manage", "submissions", "submissions:manage", "blogs", "blogs:manage", "chats", "chats:manage", "settings", "settings:manage", "team", "team:manage", "users", "users:manage", "profile"],
  sales_agent: ["inquiries", "inquiries:manage", "profile"],
  sales_manager: ["dashboard", "analytics", "properties", "properties:manage", "inquiries", "inquiries:manage", "submissions", "submissions:manage", "chats", "chats:manage", "profile"],
  marketing_manager: ["dashboard", "analytics", "properties", "inquiries", "blogs", "blogs:manage", "profile"],
  listing_manager: ["dashboard", "analytics", "properties", "properties:manage", "submissions", "submissions:manage", "inquiries", "profile"],
  content_manager: ["blogs", "blogs:manage", "profile"]
};
const tablePermissions = {
  properties: ["properties", "properties:manage"],
  buyer_inquiries: ["inquiries", "inquiries:manage"],
  lead_activities: ["inquiries", "inquiries:manage"],
  property_submissions: ["submissions", "submissions:manage"],
  blogs: ["blogs", "blogs:manage"],
  page_views: ["analytics", null],
  chat_conversations: ["chats", "chats:manage"],
  chat_messages: ["chats", "chats:manage"],
  site_settings: ["settings", "settings:manage"],
  profiles: ["profile", "profile"],
  user_roles: ["users", "users:manage"]
};
const fileBuckets = /* @__PURE__ */ new Set(["properties", "property-images", "blog-images"]);
const mediaLimit = 145e4;
const utf8 = new TextEncoder();
const securityHeaders = {
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://api.mapbox.com https://events.mapbox.com https://*.tiles.mapbox.com; worker-src 'self' blob:; media-src 'self' data: blob: https:; upgrade-insecure-requests",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self), payment=()"
};
app.use("*", async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    const fetchSite = c.req.header("sec-fetch-site");
    if (origin && new URL(origin).origin !== new URL(c.req.url).origin || fetchSite === "cross-site") {
      return c.json({ error: { message: "Cross-origin request blocked." } }, 403);
    }
  }
  const contentLength = Number(c.req.header("content-length") || 0);
  const bodyLimit = path.startsWith("/api/storage/") ? 16e5 : path === "/api/functions/chat" ? 32e3 : 256e3;
  if (contentLength > bodyLimit) return c.json({ error: { message: "Request body is too large." } }, 413);
  await next();
  for (const [name, value] of Object.entries(securityHeaders)) c.header(name, value);
  if (new URL(c.req.url).protocol === "https:") c.header("Strict-Transport-Security", "max-age=31536000");
  if (path.startsWith("/api/") && !path.startsWith("/api/files/") && !path.startsWith("/api/public/properties/")) c.header("Cache-Control", "no-store, max-age=0");
});
async function withinRateLimit(c, binding, key) {
  const limiter = c.env[binding];
  if (!limiter) return false;
  return (await limiter.limit({ key: String(key || "unknown").slice(0, 128) })).success;
}
function canManageBucket(user, bucket) {
  const permissions = rolePermissions[user?.role] || [];
  return ["properties", "property-images"].includes(bucket) ? permissions.includes("properties:manage") : bucket === "blog-images" && (permissions.includes("blogs:manage") || permissions.includes("team:manage"));
}
async function auditEvent(c, actorId, action, resource, outcome = "success") {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const id = uuid();
  const payload = { id, actor_id: actorId || null, action, resource, outcome, request_id: c.req.header("cf-ray") || null, created_at: now };
  await run(c, "INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)", "security_audit", id, JSON.stringify(payload), actorId || null, now, now);
}
function db(c) {
  return c.env.DB;
}
function wildcardPath(c, prefix) {
  const captured = c.req.param("*");
  const raw = captured ?? c.req.path.slice(prefix.length);
  try {
    return decodeURIComponent(raw).replace(/^\/+|\\/g, "");
  } catch {
    return "";
  }
}
async function first(c, sql, ...args) {
  return db(c).prepare(sql).bind(...args).first();
}
async function all(c, sql, ...args) {
  return (await db(c).prepare(sql).bind(...args).all()).results || [];
}
async function run(c, sql, ...args) {
  return db(c).prepare(sql).bind(...args).run();
}
async function records(c, table) {
  return all(c, "SELECT id,payload,created_at,updated_at FROM records WHERE table_name=? ORDER BY created_at DESC", table);
}
const decode = (row) => {
  try {
    return JSON.parse(row.payload);
  } catch {
    return {};
  }
};
const uuid = () => crypto.randomUUID();
const slugify = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 72).replace(/-$/, "");
const propertySlug = (row) => row.seo_slug || `${slugify(`${row.title}-${row.location}`)}-${String(row.id).replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase()}`;
const legacyPropertySlug = (row) => slugify(`${row.title}-${row.location}`);
const randomToken = (bytes = 32) => {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
function encodeBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
}
function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function digest(value) {
  const out = await crypto.subtle.digest("SHA-256", utf8.encode(value));
  return [...new Uint8Array(out)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveBits"]);
  const versioned = salt.startsWith("v2:");
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: utf8.encode(versioned ? salt.slice(3) : salt), iterations: 1e5, hash: "SHA-256" }, key, 256);
  return [...new Uint8Array(bits)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
const newPasswordSalt = () => `v2:${randomToken(18)}`;
function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function currentUser(c) {
  const token = getCookie(c, "nv_session");
  if (!token) return null;
  const row = await first(c, `SELECT u.id,u.email,u.full_name,u.phone,u.role,u.active,s.expires_at
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`, await digest(token));
  if (!row || !row.active || row.expires_at < Date.now()) {
    await run(c, "DELETE FROM sessions WHERE token_hash=?", await digest(token));
    return null;
  }
  const { active, expires_at, ...user } = row;
  return { ...user, permissions: rolePermissions[user.role] || [] };
}
const staff = (user) => user && staffRoles.has(user.role);
const admin = (user) => user?.role === "admin";
function access(table, method, user) {
  if (!allowedTables.has(table)) return "Unknown data collection.";
  if (method === "GET" && !user) return publicReadable.has(table) ? null : "Authentication required.";
  if (method === "POST" && publicInsert.has(table) && !user) return null;
  if (method === "PATCH" && table === "chat_conversations" && !user) return null;
  if (!staff(user)) return "Authentication required.";
  const [readPermission, writePermission] = tablePermissions[table] || [];
  const requiredPermission = method === "GET" ? readPermission : writePermission;
  if (!requiredPermission || !rolePermissions[user.role]?.includes(requiredPermission)) return "Your role does not have access to this area.";
  return null;
}
function matches(row, filters) {
  return filters.every(({ field, op, value }) => {
    const actual = row[field];
    if (op === "is") return value === null ? actual == null : actual === value;
    if (op === "neq") return actual !== value;
    if (op === "gte") return actual >= value;
    if (op === "lte") return actual <= value;
    if (op === "gt") return actual > value;
    if (op === "lt") return actual < value;
    if (op === "in") return Array.isArray(value) && value.some((entry) => String(entry) === String(actual));
    if (op === "ilike") return String(actual ?? "").toLowerCase().includes(String(value).replaceAll("%", "").toLowerCase());
    return String(actual ?? "") === String(value ?? "");
  });
}
const mutableFields = {
  properties: /* @__PURE__ */ new Set(["title", "location", "county", "price", "property_type", "listing_purpose", "description", "seller_name", "seller_phone", "size", "images", "videos", "video_url", "latitude", "longitude", "bedrooms", "bathrooms", "amenities", "features", "image_url", "status", "is_admin_property", "is_verified", "is_demo", "seo_title", "seo_description", "seo_slug", "canonical_url", "social_image", "noindex", "reference", "source_url", "source_name", "image_disclaimer", "legacy_slugs"]),
  buyer_inquiries: /* @__PURE__ */ new Set(["buyer_name", "buyer_phone", "buyer_email", "property_id", "message", "source", "inquiry_source", "lead_status", "stage", "priority", "assigned_to", "follow_up_date", "follow_up_notes", "archived_at", "updated_at"]),
  lead_activities: /* @__PURE__ */ new Set(["inquiry_id", "activity_type", "summary", "created_by"]),
  property_submissions: /* @__PURE__ */ new Set(["title", "location", "county", "price", "property_type", "listing_purpose", "description", "size", "bedrooms", "bathrooms", "images", "submitter_name", "submitter_phone", "submitter_email", "contact_name", "contact_phone", "contact_email", "status", "created_property_id", "reviewed_at", "review_notes"]),
  blogs: /* @__PURE__ */ new Set(["title", "slug", "excerpt", "content", "featured_image", "author_id", "author_name", "published", "published_at", "tags", "seo_title", "seo_description", "seo_keywords", "canonical_url", "social_title", "social_description", "social_image", "noindex", "references", "reviewed_at", "view_count"]),
  site_settings: /* @__PURE__ */ new Set(["whatsapp_phone", "call_phone", "members"]),
  chat_conversations: /* @__PURE__ */ new Set(["conversation_id", "session_id", "user_display_name", "user_phone", "started_at", "last_message", "ended_at", "completed_at", "rating", "rating_feedback", "summary"]),
  chat_messages: /* @__PURE__ */ new Set(["conversation_id", "session_id", "role", "content"]),
  contact_submissions: /* @__PURE__ */ new Set(["name", "phone", "email", "message"]),
  site_visits: /* @__PURE__ */ new Set(["visitor_name", "visitor_phone", "visitor_email", "property_id", "notes", "preferred_date", "preferred_time"]),
  page_views: /* @__PURE__ */ new Set(["path", "title", "referrer", "session_id"]),
  profiles: /* @__PURE__ */ new Set(["full_name", "phone"])
};
function safeInput(table, input, user) {
  const allowed = mutableFields[table];
  if (!allowed || !input || typeof input !== "object" || Array.isArray(input)) return null;
  const result = Object.fromEntries(Object.entries(input).filter(([key]) => allowed.has(key)));
  if (table === "buyer_inquiries" && user?.role === "sales_agent") delete result.assigned_to;
  return result;
}
function parseFilters(c) {
  let filters;
  try {
    filters = JSON.parse(c.req.query("filters") || "[]");
  } catch {
    return null;
  }
  if (!Array.isArray(filters) || filters.length > 20 || filters.some((item) => !item || typeof item.field !== "string" || !/^[a-zA-Z0-9_]{1,64}$/.test(item.field) || !["eq", "is", "neq", "gte", "lte", "gt", "lt", "in", "ilike"].includes(item.op) || typeof item.value === "string" && item.value.length > 500 || Array.isArray(item.value) && item.value.length > 100)) return null;
  return filters;
}
function publicFields(table, row, user) {
  if (user) return row;
  const fields = {
    properties: ["id", "title", "location", "county", "price", "property_type", "listing_purpose", "description", "size", "images", "video_url", "image_url", "latitude", "longitude", "bedrooms", "bathrooms", "amenities", "features", "status", "created_at", "updated_at", "seo_slug", "reference"],
    blogs: ["id", "title", "slug", "excerpt", "content", "featured_image", "author_name", "published", "published_at", "tags", "seo_title", "seo_description", "seo_keywords", "canonical_url", "social_title", "social_description", "social_image", "noindex", "references", "view_count", "created_at", "updated_at"],
    site_settings: row.id === "contact_numbers" ? ["id", "whatsapp_phone", "call_phone"] : ["id", "members"],
    buyer_inquiries: ["id", "buyer_name", "buyer_phone", "buyer_email", "property_id", "message", "lead_status", "created_at", "stage"]
  }[table];
  if (fields) return Object.fromEntries(Object.entries(row).filter(([key]) => fields.includes(key)));
  return row;
}
async function canSee(c, table, row, user) {
  if (!user) {
    if (table === "properties") return row.status === "available" && !row.is_demo;
    if (table === "blogs") return row.published === true;
    if (table === "site_settings") return ["contact_numbers", "team_members"].includes(row.id);
    if (table === "chat_conversations") return true;
    return false;
  }
  if (user.role === "sales_agent" && table === "buyer_inquiries") return row.assigned_to === user.id;
  if (user.role === "sales_agent" && table === "lead_activities") {
    const lead = await first(c, "SELECT payload FROM records WHERE table_name=? AND id=?", "buyer_inquiries", row.inquiry_id);
    return lead ? decode(lead).assigned_to === user.id : false;
  }
  return true;
}
async function selectRecords(c, table) {
  return (await records(c, table)).map(decode);
}
async function saveRecord(c, table, record, ownerId = null, existingId = null) {
  const now = record.updated_at || (/* @__PURE__ */ new Date()).toISOString();
  record.updated_at = now;
  if (existingId) await run(c, "UPDATE records SET payload=?,updated_at=? WHERE table_name=? AND id=?", JSON.stringify(record), now, table, existingId);
  else await run(c, "INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)", table, record.id, JSON.stringify(record), ownerId, record.created_at, now);
}
function emailEncryptionReady(env) {
  return typeof env.EMAIL_SETTINGS_ENCRYPTION_KEY === "string" && env.EMAIL_SETTINGS_ENCRYPTION_KEY.length >= 32;
}
async function loadEmailSettings(c) {
  const row = await first(c, "SELECT payload FROM records WHERE table_name=? AND id=?", EMAIL_SETTINGS_TABLE, EMAIL_SETTINGS_ID);
  return row ? decode(row) : null;
}
function smtpSession(socket) {
  let reader = socket.readable.getReader();
  let writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  let buffer = "";
  const readLine = async () => {
    while (true) {
      const position = buffer.indexOf("\r\n");
      if (position >= 0) {
        const line = buffer.slice(0, position);
        buffer = buffer.slice(position + 2);
        if (line.length > 2048) throw new Error("SMTP response line exceeded its limit.");
        return line;
      }
      const { value, done } = await reader.read();
      if (done) throw new Error("SMTP connection closed unexpectedly.");
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 16384) throw new Error("SMTP response exceeded its limit.");
    }
  };
  const response = async (expectedCode) => {
    const lines = [];
    let line;
    do {
      line = await readLine();
      lines.push(line);
      if (lines.length > 50) throw new Error("SMTP response had too many lines.");
    } while (/^\d{3}-/.test(line));
    const code = Number(lines[lines.length - 1]?.slice(0, 3));
    if (code !== expectedCode) throw new Error(`SMTP server returned ${code || "an invalid response"}.`);
    return lines;
  };
  return {
    response,
    async command(value, expectedCode) {
      await writer.write(new TextEncoder().encode(`${value}\r
`));
      return response(expectedCode);
    },
    async sendData(value) {
      await writer.write(new TextEncoder().encode(value));
      return response(250);
    },
    async close() {
      try {
        reader.releaseLock();
      } catch {
      }
      try {
        writer.releaseLock();
      } catch {
      }
    }
  };
}
async function sendSmtpEmail(env, settings, { recipient, subject, text, replyTo }) {
  if (!settings?.password_ciphertext || !emailEncryptionReady(env)) throw new Error("Email delivery is not configured.");
  const password = await decryptSmtpPassword(settings, env.EMAIL_SETTINGS_ENCRYPTION_KEY);
  if (!password) throw new Error("Email delivery is not configured.");
  const socket = connect(
    { hostname: BREVO_SMTP_DEFAULTS.host, port: BREVO_SMTP_DEFAULTS.port },
    { secureTransport: "on" }
  );
  const timeout = setTimeout(() => {
    void socket.close().catch(() => {
    });
  }, 15e3);
  let session = smtpSession(socket);
  try {
    await socket.opened;
    await session.response(220);
    await session.command("EHLO numero-ventures.co.ke", 250);
    await session.command("AUTH LOGIN", 334);
    await session.command(bytesToBase64(new TextEncoder().encode(settings.username)), 334);
    await session.command(bytesToBase64(new TextEncoder().encode(password)), 235);
    await session.command(`MAIL FROM:<${settings.sender_email}>`, 250);
    await session.command(`RCPT TO:<${recipient}>`, 250);
    await session.command("DATA", 354);
    await session.sendData(buildSmtpMessage({ settings, recipient, subject, text, replyTo }));
    try {
      await session.command("QUIT", 221);
    } catch {
    }
  } finally {
    clearTimeout(timeout);
    await session.close();
    try {
      await socket.close();
    } catch {
    }
  }
}
app.onError((error, c) => {
  console.error("[api]", error);
  return c.json({ error: { message: "The request could not be completed." } }, 500);
});
app.get("/api/health", (c) => c.json({ ok: true, name: "Numero Ventures API" }));
app.get("/api/auth/session", async (c) => c.json({ user: await currentUser(c) }));
app.post("/api/auth/login", async (c) => {
  if (!await withinRateLimit(c, "LOGIN_RATE_LIMIT", c.req.header("cf-connecting-ip"))) return c.json({ error: { message: "Too many sign-in attempts. Please wait and try again." } }, 429);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (email.length > 254 || password.length > 256) return c.json({ error: { message: "Email or password is incorrect." } }, 401);
  const user = await first(c, "SELECT * FROM users WHERE email=? AND active=1", email);
  const salt = user?.password_salt || "numero-unknown-user-salt";
  const actual = await passwordHash(password, salt);
  const expected = user?.password_hash || "0".repeat(64);
  if (!user || !equal(actual, expected)) return c.json({ error: { message: "Email or password is incorrect." } }, 401);
  if (!salt.startsWith("v2:")) {
    const upgradedSalt = newPasswordSalt();
    await run(c, "UPDATE users SET password_hash=?,password_salt=? WHERE id=?", await passwordHash(password, upgradedSalt), upgradedSalt, user.id);
  }
  const token = randomToken();
  const expires = Date.now() + 7 * 24 * 60 * 60 * 1e3;
  await run(c, "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)", await digest(token), user.id, expires);
  await auditEvent(c, user.id, "auth.login", "session");
  setCookie(c, "nv_session", token, { httpOnly: true, secure: new URL(c.req.url).protocol === "https:", sameSite: "Lax", path: "/", maxAge: 7 * 24 * 60 * 60 });
  return c.json({ user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, phone: user.phone, permissions: rolePermissions[user.role] || [] }, expires_at: expires });
});
app.post("/api/auth/logout", async (c) => {
  const token = getCookie(c, "nv_session");
  if (token) {
    const user = await currentUser(c);
    await run(c, "DELETE FROM sessions WHERE token_hash=?", await digest(token));
    if (user) await auditEvent(c, user.id, "auth.logout", "session");
  }
  deleteCookie(c, "nv_session", { path: "/" });
  return c.json({ ok: true });
});
app.patch("/api/auth/password", async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: "Authentication required." } }, 401);
  if (!await withinRateLimit(c, "LOGIN_RATE_LIMIT", `password:${user.id}`)) return c.json({ error: { message: "Password change limit reached. Please wait and try again." } }, 429);
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.current_password !== "string" || typeof body.password !== "string" || body.password.length < 12 || body.password.length > 256 || body.current_password.length > 256) return c.json({ error: { message: "Enter your current password and a new password with at least 12 characters." } }, 400);
  const stored = await first(c, "SELECT password_hash,password_salt FROM users WHERE id=?", user.id);
  const actual = await passwordHash(body.current_password, stored.password_salt);
  if (!equal(actual, stored.password_hash)) return c.json({ error: { message: "Current password is incorrect." } }, 401);
  const salt = newPasswordSalt();
  await run(c, "UPDATE users SET password_hash=?,password_salt=? WHERE id=?", await passwordHash(body.password, salt), salt, user.id);
  await run(c, "DELETE FROM sessions WHERE user_id=?", user.id);
  await auditEvent(c, user.id, "auth.password_change", `user:${user.id}`);
  deleteCookie(c, "nv_session", { path: "/" });
  return c.json({ ok: true });
});
const safeUser = (row) => ({ id: row.id, email: row.email, full_name: row.full_name, phone: row.phone, role: row.role, active: !!row.active, created_at: row.created_at, permissions: rolePermissions[row.role] || [] });
app.get("/api/admin/users", async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error: { message: "Administrator access required." } }, actor ? 403 : 401);
  const users = await all(c, "SELECT id,email,full_name,phone,role,active,created_at FROM users ORDER BY created_at DESC");
  return c.json({ data: users.map(safeUser) }, 200, { "Cache-Control": "no-store, max-age=0" });
});
app.post("/api/admin/users", async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error: { message: "Administrator access required." } }, actor ? 403 : 401);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const fullName = String(body.full_name || "").trim();
  const phone = String(body.phone || "").trim() || null;
  const role = String(body.role || "sales_agent");
  const password = String(body.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: { message: "Enter a valid email address." } }, 400);
  if (fullName.length < 2) return c.json({ error: { message: "Enter the team member’s full name." } }, 400);
  if (!staffRoles.has(role)) return c.json({ error: { message: "Choose a valid staff role." } }, 400);
  if (password.length < 12) return c.json({ error: { message: "Use an initial password with at least 12 characters." } }, 400);
  if (await first(c, "SELECT id FROM users WHERE email=?", email)) return c.json({ error: { message: "An account already uses that email." } }, 409);
  const id = uuid();
  const salt = newPasswordSalt();
  await run(c, "INSERT INTO users(id,email,full_name,phone,role,password_hash,password_salt,active) VALUES(?,?,?,?,?,?,?,1)", id, email, fullName, phone, role, await passwordHash(password, salt), salt);
  await auditEvent(c, actor.id, "users.create", `user:${id}`);
  const row = await first(c, "SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?", id);
  return c.json({ data: safeUser(row) }, 201);
});
app.patch("/api/admin/users/:id", async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error: { message: "Administrator access required." } }, actor ? 403 : 401);
  const id = c.req.param("id");
  const existing = await first(c, "SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?", id);
  if (!existing) return c.json({ error: { message: "User not found." } }, 404);
  const body = await c.req.json().catch(() => ({}));
  const role = body.role === void 0 ? existing.role : String(body.role);
  const active = body.active === void 0 ? !!existing.active : body.active === true;
  const fullName = body.full_name === void 0 ? existing.full_name : String(body.full_name).trim();
  const phone = body.phone === void 0 ? existing.phone : String(body.phone || "").trim() || null;
  const password = body.password === void 0 ? "" : String(body.password);
  if (!staffRoles.has(role)) return c.json({ error: { message: "Choose a valid staff role." } }, 400);
  if (fullName.length < 2) return c.json({ error: { message: "Enter the team member’s full name." } }, 400);
  if (password && password.length < 12) return c.json({ error: { message: "Use a password with at least 12 characters." } }, 400);
  const changesRemoveAdmin = existing.role === "admin" && existing.active && (role !== "admin" || !active);
  if (actor.id === id && changesRemoveAdmin) return c.json({ error: { message: "Use another administrator account to change your own administrator access." } }, 400);
  if (changesRemoveAdmin) {
    const admins = await first(c, "SELECT COUNT(*) AS count FROM users WHERE role=? AND active=1", "admin");
    if ((admins?.count || 0) <= 1) return c.json({ error: { message: "The last active administrator cannot be deactivated or reassigned." } }, 400);
  }
  if (password) {
    const salt = newPasswordSalt();
    await run(c, "UPDATE users SET full_name=?,phone=?,role=?,active=?,password_hash=?,password_salt=? WHERE id=?", fullName, phone, role, active ? 1 : 0, await passwordHash(password, salt), salt, id);
    await run(c, "DELETE FROM sessions WHERE user_id=?", id);
  } else {
    await run(c, "UPDATE users SET full_name=?,phone=?,role=?,active=? WHERE id=?", fullName, phone, role, active ? 1 : 0, id);
  }
  if (password || role !== existing.role || active !== !!existing.active) await run(c, "DELETE FROM sessions WHERE user_id=?", id);
  await auditEvent(c, actor.id, "users.update", `user:${id}`);
  const updated = await first(c, "SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?", id);
  return c.json({ data: safeUser(updated) });
});
function publicEmailSettings(settings) {
  if (!settings) return null;
  return {
    host: settings.host || BREVO_SMTP_DEFAULTS.host,
    port: settings.port || BREVO_SMTP_DEFAULTS.port,
    username: settings.username || "",
    sender_email: settings.sender_email || "",
    sender_name: settings.sender_name || "Numero Ventures LTD",
    notification_email: settings.notification_email || "",
    password_configured: Boolean(settings.password_ciphertext)
  };
}
app.get("/api/admin/email-settings", async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error: { message: "Administrator access required." } }, actor ? 403 : 401);
  const settings = await loadEmailSettings(c);
  const subscribers = await all(c, "SELECT payload FROM records WHERE table_name=? ORDER BY created_at DESC LIMIT 500", NEWSLETTER_TABLE);
  return c.json({
    data: publicEmailSettings(settings),
    encryption_ready: emailEncryptionReady(c.env),
    subscribers: subscribers.map((row) => decode(row)).filter((row) => isValidEmail(row.email)).map(({ email, created_at }) => ({ email, created_at }))
  }, 200, { "Cache-Control": "no-store, max-age=0" });
});
app.put("/api/admin/email-settings", async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error: { message: "Administrator access required." } }, actor ? 403 : 401);
  if (!emailEncryptionReady(c.env)) return c.json({ error: { message: "Add the EMAIL_SETTINGS_ENCRYPTION_KEY Worker secret before saving SMTP credentials." } }, 503);
  const body = await c.req.json().catch(() => ({}));
  const existing = await loadEmailSettings(c);
  let normalized;
  try {
    normalized = normalizeEmailSettings(body, existing);
  } catch (error) {
    return c.json({ error: { message: error instanceof Error ? error.message : "SMTP settings are invalid." } }, 400);
  }
  if (normalized.smtp_password) {
    Object.assign(normalized, await encryptSmtpPassword(normalized.smtp_password, c.env.EMAIL_SETTINGS_ENCRYPTION_KEY));
  } else if (!normalized.password_ciphertext) {
    return c.json({ error: { message: "Enter the Brevo SMTP key from Brevo SMTP settings." } }, 400);
  }
  const { smtp_password, ...safeSettings } = normalized;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const record = { ...safeSettings, id: EMAIL_SETTINGS_ID, updated_at: now, created_at: existing?.created_at || now };
  await saveRecord(c, EMAIL_SETTINGS_TABLE, record, actor.id, existing ? EMAIL_SETTINGS_ID : null);
  await auditEvent(c, actor.id, "email_settings.update", "settings:brevo_smtp");
  return c.json({ data: publicEmailSettings(record), message: "Brevo SMTP settings saved." }, 200, { "Cache-Control": "no-store, max-age=0" });
});
app.post("/api/admin/email-settings/test", async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error: { message: "Administrator access required." } }, actor ? 403 : 401);
  const settings = await loadEmailSettings(c);
  if (!settings?.password_ciphertext || !emailEncryptionReady(c.env)) return c.json({ error: { message: "Save complete SMTP settings before sending a test." } }, 400);
  try {
    await sendSmtpEmail(c.env, settings, {
      recipient: settings.notification_email,
      subject: "Numero Ventures SMTP test",
      text: "This is a test message from Numero Ventures staff settings. Brevo SMTP delivery is working."
    });
  } catch (error) {
    console.warn("[email] SMTP test failed:", error instanceof Error ? error.message : "unknown error");
    return c.json({ error: { message: "The SMTP test could not be sent. Check the Brevo SMTP username, key, and verified sender." } }, 502);
  }
  await auditEvent(c, actor.id, "email_settings.test", "settings:brevo_smtp");
  return c.json({ ok: true, message: `Test email sent to ${settings.notification_email}.` });
});
app.post("/api/newsletter/subscribe", async (c) => {
  if (!await withinRateLimit(c, "PUBLIC_WRITE_RATE_LIMIT", `ip:${c.req.header("cf-connecting-ip")}`)) return c.json({ error: { message: "Please wait a moment before trying again." } }, 429);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) return c.json({ error: { message: "Enter a valid email address." } }, 400);
  const settings = await loadEmailSettings(c);
  if (!settings?.password_ciphertext || !emailEncryptionReady(c.env)) return c.json({ error: { message: "Email sign-up is temporarily unavailable. Please try again later." } }, 503);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const id = await digest(`newsletter:${email}`);
  const inserted = await run(c, "INSERT OR IGNORE INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)", NEWSLETTER_TABLE, id, JSON.stringify({ id, email, status: "subscribed", consent_at: now, source: "website newsletter", created_at: now, updated_at: now }), null, now, now);
  if (!inserted?.meta?.changes) return c.json({ ok: true, alreadySubscribed: true, message: "This email is already subscribed." });
  let emailSent = false;
  if (settings?.password_ciphertext && emailEncryptionReady(c.env)) {
    try {
      await sendSmtpEmail(c.env, settings, {
        recipient: settings.notification_email,
        subject: "New Numero Ventures newsletter subscriber",
        text: `A visitor subscribed to property updates.

Email: ${email}
Subscribed: ${now}`,
        replyTo: email
      });
      emailSent = true;
    } catch (error) {
      console.warn("[email] Newsletter notification failed:", error instanceof Error ? error.message : "unknown error");
    }
  }
  return c.json({ ok: true, emailSent, message: emailSent ? "You’re subscribed. Thank you for joining us." : "Your subscription was saved, but the team notification could not be sent." }, emailSent ? 201 : 202);
});
app.post("/api/contact-submission", async (c) => {
  if (!await withinRateLimit(c, "PUBLIC_WRITE_RATE_LIMIT", `ip:${c.req.header("cf-connecting-ip")}`)) return c.json({ error: { message: "Please wait a moment before trying again." } }, 429);
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 120);
  const phone = String(body.phone || "").trim().slice(0, 40);
  const email = String(body.email || "").trim().toLowerCase();
  const message = String(body.message || "").trim().slice(0, 8e3);
  if (name.length < 2 || !phone || !isValidEmail(email) || message.length < 10) return c.json({ error: { message: "Enter your name, phone, a valid email address, and a message of at least 10 characters." } }, 400);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const id = uuid();
  const submission = { id, name, phone, email, message, created_at: now, updated_at: now };
  await saveRecord(c, "contact_submissions", submission);
  const lead = { id: uuid(), buyer_name: name, buyer_phone: phone, buyer_email: email, property_id: null, message, stage: "New", source: "Website contact form", lead_status: "warm", created_at: now, updated_at: now };
  await saveRecord(c, "buyer_inquiries", lead);
  await auditEvent(c, null, "contact_submissions.create", `contact_submissions:${id}`);
  const settings = await loadEmailSettings(c);
  let emailSent = false;
  if (settings?.password_ciphertext && emailEncryptionReady(c.env)) {
    try {
      await sendSmtpEmail(c.env, settings, {
        recipient: settings.notification_email,
        subject: `Website enquiry from ${name}`,
        text: `A visitor sent a message through the Numero Ventures contact form.

Name: ${name}
Phone: ${phone}
Email: ${email}

Message:
${message}`,
        replyTo: email
      });
      emailSent = true;
    } catch (error) {
      console.warn("[email] Contact notification failed:", error instanceof Error ? error.message : "unknown error");
    }
  }
  return c.json({ ok: true, emailSent, message: emailSent ? "Your message was sent to our team." : "Your message was saved, but the team email notification could not be sent." }, 201);
});
app.get("/api/config", (c) => c.json({ mapboxToken: c.env.MAPBOX_TOKEN || null }));
app.post("/api/functions/:name", async (c) => {
  const name = c.req.param("name");
  if (name === "get-mapbox-token") return c.json({ token: c.env.MAPBOX_TOKEN || null });
  if (name !== "chat") return c.json({ error: "Unknown API function." }, 404);
  if (!await withinRateLimit(c, "CHAT_RATE_LIMIT", c.req.header("cf-connecting-ip"))) return c.json({ error: "Chat request limit reached. Please wait and try again." }, 429);
  if (!c.env.OPENAI_API_KEY) return c.json({ error: "Set OPENAI_API_KEY to enable the chat assistant." }, 503);
  const body = await c.req.json().catch(() => ({}));
  let messages;
  if (Array.isArray(body.messages)) {
    if (body.messages.length > 20 || body.messages.some((message) => !message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string" || message.content.length > 2e3)) return c.json({ error: "Chat message is invalid or too long." }, 400);
    messages = body.messages.map(({ role, content }) => ({ role, content }));
  } else {
    const prompt = body.type === "generate_description" ? `Write an accurate property description using only these supplied facts: ${String(body.propertyDetails || "").slice(0, 6e3)}` : String(body.message || body.prompt || "").slice(0, 2e3);
    if (!prompt.trim()) return c.json({ error: "A message is required." }, 400);
    messages = [{ role: "user", content: prompt }];
  }
  const response = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", signal: AbortSignal.timeout(12e3), headers: { Authorization: `Bearer ${c.env.OPENAI_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: c.env.OPENAI_MODEL || "gpt-4o-mini", messages, temperature: 0.4, max_tokens: 700 }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return c.json({ error: "The assistant could not respond right now." }, 502);
  const reply = result.choices?.[0]?.message?.content || "";
  return c.json(body.type === "generate_description" ? { description: reply, reply } : { reply, session_id: body.session_id });
});
app.all("/api/data/:table", async (c) => {
  const table = c.req.param("table");
  const user = await currentUser(c);
  const method = c.req.method;
  const accessError = access(table, method, user);
  if (accessError) return c.json({ error: { message: accessError } }, user ? 403 : 401);
  if (method === "POST" && !user && !await withinRateLimit(c, "PUBLIC_WRITE_RATE_LIMIT", `ip:${c.req.header("cf-connecting-ip")}`)) return c.json({ error: { message: "Submission limit reached. Please wait and try again." } }, 429);
  const mutation = method === "PATCH" ? await c.req.json().catch(() => ({})) : {};
  if (method === "GET") {
    const filters = parseFilters(c);
    if (!filters) return c.json({ error: { message: "Invalid query filters." } }, 400);
    let rows = (await selectRecords(c, table)).filter((row) => matches(row, filters));
    const permitted = [];
    for (const row of rows) if (await canSee(c, table, row, user)) permitted.push(row);
    rows = permitted;
    if (table === "profiles") {
      const users = await all(c, "SELECT id,email,full_name,phone,role FROM users");
      rows = users.filter((row) => user?.role === "admin" || row.id === user?.id).map((row) => ({ id: row.id, user_id: row.id, full_name: row.full_name, phone: row.phone, email: row.email, role: row.role }));
    }
    if (table === "user_roles") rows = (await all(c, "SELECT id,role FROM users")).map((row) => ({ user_id: row.id, role: row.role }));
    rows = rows.filter((row) => matches(row, filters));
    const order2 = c.req.query("order");
    if (order2) {
      const [field, direction] = order2.split(":");
      rows.sort((a, b) => (a[field] > b[field] ? 1 : a[field] < b[field] ? -1 : 0) * (direction === "asc" ? 1 : -1));
    }
    const count = rows.length;
    const offset = Number(c.req.query("offset") || 0);
    const limit = Number(c.req.query("limit") || 1e3);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1e5 || !Number.isSafeInteger(limit) || limit < 1) return c.json({ error: { message: "Invalid pagination values." } }, 400);
    return c.json({ data: rows.slice(offset, offset + Math.min(limit, 1e3)).map((row) => publicFields(table, row, user)), count }, 200, { "Cache-Control": "no-store, max-age=0" });
  }
  if (method === "POST") {
    const body = await c.req.json().catch(() => null);
    if (!body || !(Array.isArray(body) || typeof body === "object" && body) || Array.isArray(body) && (body.length < 1 || body.length > 20)) return c.json({ error: { message: "Expected a valid JSON record or a small record list." } }, 400);
    const result = [];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    for (const rawInput of Array.isArray(body) ? body : [body]) {
      const input = safeInput(table, rawInput, user);
      if (!input) return c.json({ error: { message: "Record contains invalid data." } }, 400);
      if (!user && table === "property_submissions") {
        input.status = "pending";
        delete input.created_property_id;
        delete input.reviewed_at;
        delete input.review_notes;
      }
      if (!user && table === "buyer_inquiries") {
        input.stage = "New";
        input.priority = "normal";
        input.lead_status = "warm";
        delete input.assigned_to;
      }
      if (!user && table === "chat_messages" && !["user", "assistant"].includes(input.role)) return c.json({ error: { message: "Invalid chat message role." } }, 400);
      if (Object.values(input).some((value) => typeof value === "string" && value.length > 8e3)) return c.json({ error: { message: "A text field is too long." } }, 400);
      if (!user && table === "chat_messages") {
        const conversation = (await selectRecords(c, "chat_conversations")).find((row) => row.conversation_id === input.conversation_id && row.session_id === input.session_id);
        if (!conversation) return c.json({ error: { message: "Chat session is not authorized." } }, 403);
        if (String(input.content || "").length > 2e3) return c.json({ error: { message: "Chat message is too long." } }, 400);
      }
      if (table === "profiles") {
        const profileId = String(rawInput.user_id || "");
        if (profileId !== user?.id) return c.json({ error: { message: "You may only update your own profile." } }, 403);
        await run(c, "UPDATE users SET full_name=?,phone=? WHERE id=?", String(input.full_name || user.full_name).slice(0, 120), String(input.phone || "").slice(0, 40) || null, user.id);
        result.push({ id: user.id, user_id: user.id, full_name: String(input.full_name || user.full_name).slice(0, 120), phone: String(input.phone || "").slice(0, 40) || null });
        continue;
      }
      const id = user ? String(rawInput.id || uuid()).slice(0, 128) : uuid();
      const existing = table === "chat_conversations" && input.conversation_id ? (await selectRecords(c, table)).find((row) => row.conversation_id === input.conversation_id) : null;
      const record = { ...existing, ...input, id: existing?.id || id, created_at: existing?.created_at || now, updated_at: now };
      if (table === "buyer_inquiries") {
        if (!String(record.buyer_name || "").trim() || !String(record.buyer_phone || "").trim()) return c.json({ error: { message: "Name and phone are required." } }, 400);
        record.source ||= record.inquiry_source || "Website enquiry";
        record.stage ||= "New";
        record.priority ||= "normal";
        record.lead_status ||= "warm";
      }
      if (table === "contact_submissions" && (!String(record.name || "").trim() || !String(record.phone || "").trim() || !String(record.message || "").trim())) return c.json({ error: { message: "Name, phone, and message are required." } }, 400);
      if (table === "blogs" && !user) return c.json({ error: { message: "Authentication required." } }, 401);
      if (!user && table === "chat_conversations" && existing) {
        if (existing.session_id !== input.session_id) return c.json({ error: { message: "Chat session is not authorized." } }, 403);
      }
      await saveRecord(c, table, record, user?.id || null, existing?.id || null);
      if (table === "contact_submissions") {
        const lead = { id: uuid(), buyer_name: record.name, buyer_phone: record.phone, buyer_email: record.email || null, property_id: null, message: record.message, stage: "New", source: "Website contact form", lead_status: "warm", created_at: now, updated_at: now };
        await saveRecord(c, "buyer_inquiries", lead);
      }
      if (table === "site_visits") {
        const lead = { id: uuid(), buyer_name: record.visitor_name, buyer_phone: record.visitor_phone, buyer_email: record.visitor_email || null, property_id: record.property_id, message: record.notes || "Viewing request", stage: "Viewing Scheduled", source: "Viewing request", lead_status: "hot", created_at: now, updated_at: now };
        record.inquiry_id = lead.id;
        await saveRecord(c, table, record, null, id);
        await saveRecord(c, "buyer_inquiries", lead);
      }
      result.push(record);
      if (["properties", "blogs", "property_submissions", "site_settings", "buyer_inquiries", "contact_submissions", "site_visits"].includes(table)) await auditEvent(c, user?.id || null, `${table}.create`, `${table}:${id}`);
    }
    return c.json({ data: result });
  }
  if (method === "PATCH" || method === "DELETE") {
    const filters = parseFilters(c);
    if (!filters) return c.json({ error: { message: "Invalid query filters." } }, 400);
    const hasPrimaryFilter = filters.some((filter) => filter.op === "eq" && (filter.field === "id" || table === "chat_conversations" && filter.field === "conversation_id"));
    if (!hasPrimaryFilter) return c.json({ error: { message: "Updates and deletions must target one record by its identifier." } }, 400);
    if (table === "chat_conversations" && !user && (method !== "PATCH" || !filters.some((filter) => filter.field === "session_id" && filter.op === "eq" && typeof filter.value === "string" && filter.value.length >= 16))) return c.json({ error: { message: "Chat session is not authorized." } }, 403);
    if (method === "PATCH" && (!mutation || typeof mutation !== "object" || Array.isArray(mutation) || Object.keys(mutation).length > 40)) return c.json({ error: { message: "Invalid update body." } }, 400);
    const safeMutation = safeInput(table, mutation, user);
    if (method === "PATCH" && !safeMutation) return c.json({ error: { message: "Updates are not supported for this collection." } }, 400);
    if (table === "chat_conversations" && !user && method === "PATCH") {
      const allowed = /* @__PURE__ */ new Set(["last_message", "ended_at", "completed_at", "rating", "rating_feedback", "summary"]);
      if (Object.keys(safeMutation).some((key) => !allowed.has(key))) return c.json({ error: { message: "That chat update is not allowed." } }, 403);
    }
    if (table === "buyer_inquiries" && user?.role === "sales_agent" && "assigned_to" in safeMutation) return c.json({ error: { message: "Sales agents cannot reassign leads." } }, 403);
    const rows = [];
    for (const row of await selectRecords(c, table)) if (matches(row, filters) && await canSee(c, table, row, user)) rows.push(row);
    const changed = [];
    for (const row of rows) {
      if (method === "DELETE") await run(c, "DELETE FROM records WHERE table_name=? AND id=?", table, row.id);
      else {
        const updated = { ...row, ...safeMutation, id: row.id, created_at: row.created_at, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
        await saveRecord(c, table, updated, null, row.id);
        changed.push(updated);
      }
    }
    if (["properties", "blogs", "property_submissions", "site_settings", "buyer_inquiries"].includes(table)) await auditEvent(c, user?.id || null, `${table}.${method.toLowerCase()}`, `${table}:${rows[0]?.id || "none"}`);
    return c.json({ data: changed });
  }
  return c.json({ error: { message: "Method not supported." } }, 405);
});
app.post("/api/storage/:bucket/*", async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: "Authentication required." } }, 401);
  const bucket = c.req.param("bucket");
  const path = wildcardPath(c, `/api/storage/${bucket}/`);
  if (!fileBuckets.has(bucket)) return c.json({ error: { message: "Unknown file collection." } }, 404);
  if (!canManageBucket(user, bucket)) return c.json({ error: { message: "Your role cannot upload to this file collection." } }, 403);
  if (!await withinRateLimit(c, "PUBLIC_WRITE_RATE_LIMIT", user.id)) return c.json({ error: { message: "Upload limit reached. Please wait and try again." } }, 429);
  if (!path || path.split("/").some((part) => !part || part === "." || part === "..")) return c.json({ error: { message: "Invalid file path." } }, 400);
  const form = await c.req.parseBody();
  const file = form.file;
  if (!(file instanceof File)) return c.json({ error: { message: "File field is required." } }, 400);
  if (!["image/webp", "video/webm"].includes(file.type)) return c.json({ error: { message: "Uploads must be optimized WebP images or WebM videos." } }, 415);
  if (file.size > mediaLimit) return c.json({ error: { message: "Files stored in D1 must be 1.45 MB or smaller." } }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const validWebp = bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80;
  const validWebm = bytes.length >= 4 && bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163;
  if (file.type === "image/webp" && !validWebp || file.type === "video/webm" && !validWebm) return c.json({ error: { message: "The uploaded file does not match its optimized media type." } }, 415);
  const bodyBase64 = encodeBase64(bytes);
  await run(c, "INSERT INTO media(bucket,path,content_type,body,size,body_base64) VALUES(?,?,?,X'',?,?)", bucket, path, file.type, bytes.length, bodyBase64);
  return c.json({ data: { path, size: bytes.length, content_type: file.type } });
});
app.post("/api/admin/import-image", async (c) => {
  const user = await currentUser(c);
  if (!admin(user)) return c.json({ error: { message: "Administrator access required." } }, 403);
  const { url, path } = await c.req.json().catch(() => ({}));
  let source;
  try {
    source = new URL(String(url));
  } catch {
    return c.json({ error: { message: "A valid image URL is required." } }, 400);
  }
  if (source.protocol !== "https:" || source.hostname !== "images.unsplash.com" || !/^market\/[a-z0-9-]+\.webp$/i.test(String(path || ""))) return c.json({ error: { message: "Only optimized Unsplash property images can be imported." } }, 400);
  source.searchParams.set("fm", "webp");
  source.searchParams.set("fit", "crop");
  source.searchParams.set("w", "960");
  source.searchParams.set("q", "76");
  const response = await fetch(source, { redirect: "error", signal: AbortSignal.timeout(8e3), headers: { Accept: "image/webp" }, cf: { cacheTtl: 86400, cacheEverything: true } });
  if (!response.ok || !(response.headers.get("content-type") || "").includes("image/webp")) return c.json({ error: { message: "The source did not return a WebP image." } }, 502);
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > mediaLimit) return c.json({ error: { message: "The optimized image exceeds the D1 media limit." } }, 413);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const validWebp = bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80;
  if (!validWebp || bytes.length > mediaLimit) return c.json({ error: { message: "The optimized image is invalid or exceeds the D1 media limit." } }, 413);
  await run(c, "INSERT INTO media(bucket,path,content_type,body,size,body_base64) VALUES(?, ?, ?, X'', ?, ?) ON CONFLICT(bucket,path) DO UPDATE SET content_type=excluded.content_type,body=X'',size=excluded.size,body_base64=excluded.body_base64,created_at=CURRENT_TIMESTAMP", "properties", String(path), "image/webp", bytes.length, encodeBase64(bytes));
  return c.json({ data: { path: String(path), size: bytes.length, content_type: "image/webp" } });
});
app.delete("/api/storage/:bucket", async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: "Authentication required." } }, 401);
  const bucket = c.req.param("bucket");
  if (!fileBuckets.has(bucket)) return c.json({ error: { message: "Unknown file collection." } }, 404);
  if (!canManageBucket(user, bucket)) return c.json({ error: { message: "Your role cannot delete from this file collection." } }, 403);
  const body = await c.req.json().catch(() => ({}));
  const removed = [];
  if (!Array.isArray(body.paths) || body.paths.length > 50 || body.paths.some((path) => typeof path !== "string" || !path || path.includes("..") || path.includes("\\"))) return c.json({ error: { message: "File removal request is invalid." } }, 400);
  for (const path of body.paths) {
    await run(c, "DELETE FROM media WHERE bucket=? AND path=?", bucket, path);
    removed.push({ name: path });
  }
  return c.json({ data: removed });
});
app.get("/api/storage/:bucket", async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: "Authentication required." } }, 401);
  const bucket = c.req.param("bucket");
  if (!fileBuckets.has(bucket)) return c.json({ error: { message: "Unknown file collection." } }, 404);
  if (!canManageBucket(user, bucket)) return c.json({ error: { message: "Your role cannot list this file collection." } }, 403);
  return c.json({ data: await all(c, "SELECT path AS name FROM media WHERE bucket=? ORDER BY created_at DESC LIMIT 1000", bucket) });
});
app.get("/api/files/:bucket/*", async (c) => {
  const bucket = c.req.param("bucket");
  const path = wildcardPath(c, `/api/files/${bucket}/`);
  if (!fileBuckets.has(bucket) || !path) return c.notFound();
  const file = await first(c, "SELECT content_type,body,body_base64,size FROM media WHERE bucket=? AND path=?", bucket, path);
  if (!file) return c.notFound();
  const bytes = file.body_base64 ? decodeBase64(file.body_base64) : file.body;
  return new Response(bytes, { headers: { "Content-Type": file.content_type, "Content-Length": String(file.size), "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
});
app.get("/api/public/properties/:slug", async (c) => {
  const slug = c.req.param("slug");
  const rows = await selectRecords(c, "properties");
  const property = rows.find((row) => {
    const requestSlug = slug.toLowerCase();
    const canonical = propertySlug(row).toLowerCase();
    const legacy = legacyPropertySlug(row);
    const aliases = Array.isArray(row.legacy_slugs) ? row.legacy_slugs.map((value) => String(value).toLowerCase()) : [];
    return String(row.id).toLowerCase() === requestSlug || canonical === requestSlug || aliases.includes(requestSlug) || requestSlug === legacy || requestSlug.startsWith(`${legacy}-`);
  });
  if (!property || property.is_demo || !["available", "sold"].includes(property.status)) return c.json({ error: { message: "Property not found." } }, 404);
  if (property.is_demo) return c.json({ error: { message: "Property not found." } }, 404);
  return c.json({ data: publicFields("properties", property, null), canonical_slug: propertySlug(property) }, 200, { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" });
});
app.get("/sitemap.xml", async (c) => {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");
  const names = ["pages", "services", "guides", "categories", "properties", "vehicles", "blogs"];
  const body = names.map((name) => `<sitemap><loc>${base}/sitemap-${name}.xml</loc></sitemap>`).join("");
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`, 200, { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" });
});
const xmlEscape = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
async function sendSitemap(c, entries) {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");
  const rows = entries.map(({ loc, lastmod, images = [] }) => `<url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${xmlEscape(String(lastmod).slice(0, 10))}</lastmod>` : ""}${images.map((src) => `<image:image><image:loc>${xmlEscape(new URL(src, base).href)}</image:loc></image:image>`).join("")}</url>`).join("");
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${rows}</urlset>`, 200, { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" });
}
app.get("/sitemap-pages.xml", (c) => sendSitemap(c, ["/", "/about", "/contact", "/properties", "/buyers", "/property-sellers", "/investors", "/property-developers", "/diaspora-investors", "/property-guides", "/frequently-asked-questions", "/blogs"].map((path) => ({ loc: `${(c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "")}${path}` }))));
app.get("/sitemap-services.xml", (c) => sendSitemap(c, ["/our-services", "/services/property-sales-marketing", "/services/property-marketing", "/services/property-selling", "/services/property-appraisal", "/services/investment-consultancy", "/services/property-acquisition", "/services/buyer-advisory", "/services/developer-marketing"].map((path) => ({ loc: `${(c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "")}${path}` }))));
app.get("/sitemap-guides.xml", (c) => sendSitemap(c, ["/property-guides/buying-land-in-kenya", "/property-guides/verify-title-deed-kenya", "/property-guides/official-land-search-kenya"].map((path) => ({ loc: `${(c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "")}${path}` }))));
app.get("/sitemap-categories.xml", async (c) => {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");
  const rows = (await selectRecords(c, "properties")).filter((r) => r.status === "available" && !r.noindex && !r.is_demo);
  const defs = { land: ["land", "plot"], apartments: ["apartment"], houses: ["house"], commercial: ["commercial"] };
  const entries = Object.entries(defs).filter(([, types]) => rows.some((r) => types.includes(r.property_type))).map(([name]) => ({ loc: `${base}/properties/${name}` }));
  for (const location of new Set(rows.map((r) => slugify(r.county || r.location || "")).filter(Boolean))) entries.push({ loc: `${base}/locations/${location}` });
  return sendSitemap(c, entries);
});
app.get("/sitemap-properties.xml", async (c) => {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");
  const rows = (await selectRecords(c, "properties")).filter((r) => r.status === "available" && !r.noindex && !r.is_demo);
  return sendSitemap(c, rows.map((r) => ({ loc: workerPropertyCanonical(r, base), lastmod: r.updated_at || r.created_at, images: r.images || (r.image_url ? [r.image_url] : []) })));
});
app.get("/sitemap-vehicles.xml", (c) => sendSitemap(c, []));
app.get("/sitemap-blogs.xml", async (c) => {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");
  const rows = (await selectRecords(c, "blogs")).filter((r) => r.published && !r.noindex && r.slug);
  return sendSitemap(c, rows.map((r) => ({ loc: `${base}/blog/${encodeURIComponent(r.slug)}`, lastmod: r.updated_at || r.published_at, images: r.featured_image ? [r.featured_image] : [] })));
});
app.get("/robots.txt", (c) => c.text(`User-agent: *
Allow: /
Disallow: /api/
Disallow: /staff
Disallow: /admin
Sitemap: ${(c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "")}/sitemap.xml
`, 200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }));
const htmlEscape = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
function workerPropertyCanonical(property, base) {
  const fallback = `${base}/property/${encodeURIComponent(propertySlug(property))}`;
  try {
    const candidate = new URL(property.canonical_url, base);
    return candidate.origin === new URL(base).origin ? candidate.href : fallback;
  } catch {
    return fallback;
  }
}
app.get("/property/:slug", async (c) => {
  const requested = c.req.param("slug");
  const rows = await selectRecords(c, "properties");
  const property = rows.find((r) => !r.is_demo && ["available", "sold"].includes(r.status) && (r.id === requested || propertySlug(r) === requested));
  if (!property) return c.notFound();
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");
  const canonical = workerPropertyCanonical(property, base);
  if (requested !== propertySlug(property)) return c.redirect(canonical, 301);
  const rent = property.listing_purpose === "rent";
  const title = property.seo_title || `${property.title} for ${rent ? "Rent" : "Sale"} in ${property.location} | Numero Ventures Ltd.`;
  const description = String(property.seo_description || `${property.title} for ${rent ? "rent" : "sale"} in ${property.location}, Kenya. View price, features and photos, then contact Numero Ventures Ltd. to enquire.`).slice(0, 160);
  const image = property.social_image || property.images?.[0] || property.image_url || `${base}/numero-ventures-logo.webp`;
  const price = property.price ? `KES ${Number(property.price).toLocaleString("en-KE")}` : "Price on request";
  const schema = { "@context": "https://schema.org", "@type": property.property_type === "apartment" ? "Apartment" : property.property_type === "house" ? "House" : "Place", name: property.title, description: property.description || description, url: canonical, image: property.images || [image], address: { "@type": "PostalAddress", addressLocality: property.location, addressCountry: "KE" }, offers: property.price ? { "@type": "Offer", price: property.price, priceCurrency: "KES", availability: property.status === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock", url: canonical } : void 0 };
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${base}/` }, { "@type": "ListItem", position: 2, name: "Properties", item: `${base}/properties` }, { "@type": "ListItem", position: 3, name: property.title, item: canonical }] };
  const response = await c.env.ASSETS.fetch(new Request(new URL("/index.html", c.req.url), { headers: c.req.raw.headers }));
  if (!response.ok) return response;
  let html = await response.text();
  const head = `<meta name="description" content="${htmlEscape(description)}"><meta name="robots" content="${property.noindex || property.status !== "available" ? "noindex, nofollow" : "index, follow, max-image-preview:large"}"><link rel="canonical" href="${htmlEscape(canonical)}"><meta property="og:type" content="website"><meta property="og:title" content="${htmlEscape(title)}"><meta property="og:description" content="${htmlEscape(description)}"><meta property="og:image" content="${htmlEscape(image)}"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify([schema, crumbs]).replaceAll("<", "\\u003c")}<\/script>`;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${htmlEscape(title)}</title>`).replace(/<meta\s+name="description"[^>]*>/i, "").replace(/<meta\s+name="robots"[^>]*>/gi, "").replace(/<link\s+rel="canonical"[^>]*>/gi, "").replace("</head>", `${head}</head>`);
  const markup = `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/properties">Listings</a> / ${htmlEscape(property.location)}</nav><article><h1>${htmlEscape(property.title)}</h1><p>${htmlEscape(property.listing_purpose === "rent" ? "For rent" : "For sale")} · ${htmlEscape(property.property_type || "Property")} · ${htmlEscape(property.location)}, Kenya</p><p><strong>${htmlEscape(price)}</strong></p>${image ? `<img src="${htmlEscape(image)}" alt="${htmlEscape(property.title)} in ${htmlEscape(property.location)}" width="1200" height="800">` : ""}<p>${htmlEscape(property.description || description)}</p>${property.size ? `<p>Size: ${htmlEscape(property.size)}</p>` : ""}${property.bedrooms ? `<p>Bedrooms: ${htmlEscape(property.bedrooms)}</p>` : ""}${property.bathrooms ? `<p>Bathrooms: ${htmlEscape(property.bathrooms)}</p>` : ""}<p><a href="/contact">Contact Numero Ventures Ltd. about this property</a></p></article></main>`;
  html = html.replace(/<div\s+id="root"[^>]*><\/div>/i, `<div id="root">${markup}</div>`);
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
});
app.all("/api/events", async (c) => {
  const user = await currentUser(c);
  if (!user || !rolePermissions[user.role]?.includes("analytics")) return c.json({ error: { message: "Analytics access is required." } }, user ? 403 : 401);
  if (!await withinRateLimit(c, "PUBLIC_WRITE_RATE_LIMIT", `sse:${user.id}`)) return c.json({ error: { message: "Too many open data streams." } }, 429);
  const stream = new ReadableStream({ start(controller) {
    const enc = new TextEncoder();
    controller.enqueue(enc.encode(": connected\n\n"));
    const timer = setInterval(() => controller.enqueue(enc.encode(": keepalive\n\n")), 25e3);
    c.req.raw.signal.addEventListener("abort", () => {
      clearInterval(timer);
      try {
        controller.close();
      } catch {
      }
    }, { once: true });
  } });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-store", "Connection": "keep-alive", "X-Accel-Buffering": "no" } });
});
app.all("*", async (c) => {
  if (c.req.path.startsWith("/api/")) return c.json({ error: { message: "Not found." } }, 404);
  const response = await c.env.ASSETS.fetch(c.req.raw);
  if (response.status !== 404) return response;
  const assetUrl = new URL("/index.html", c.req.url);
  const shell = await c.env.ASSETS.fetch(new Request(assetUrl, { headers: c.req.raw.headers }));
  if (!shell.ok) return shell;
  const html = await shell.text();
  if (c.req.path === "/admin" || c.req.path.startsWith("/admin/") || c.req.path === "/staff" || c.req.path.startsWith("/staff/")) return new Response(html.replace("</head>", '<meta name="robots" content="noindex, nofollow"></head>'), { status: 200, headers: shell.headers });
  return new Response(html, { status: 200, headers: shell.headers });
});
const workerEntry = app ?? {};
export {
  workerEntry as default
};
