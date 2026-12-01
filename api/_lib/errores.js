"use strict";
class HttpError extends Error {
    constructor(status, mensaje, codigo = undefined, extra = undefined) {
        super(mensaje);
        this.status = status;
        this.codigo = codigo;
        this.extra = extra;
    }
}
const httpError = (status, mensaje, codigo, extra) => new HttpError(status, mensaje, codigo, extra);
module.exports = { HttpError, httpError };
