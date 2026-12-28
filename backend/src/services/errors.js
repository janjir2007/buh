class ApiError extends Error {
  // errors: олон зүйлийн аль нь яагаад болоогүй жагсаалт (заавал биш)
  constructor(status, message, errors) {
    super(message);
    this.errors = errors;
    this.name = 'ApiError';
    this.status = status;
  }
}

const bad = (message) => new ApiError(400, message);
const forbidden = (message) => new ApiError(403, message);
const notFound = (message = 'Мэдээлэл олдсонгүй.') => new ApiError(404, message);
const conflict = (message) => new ApiError(409, message);

module.exports = { ApiError, bad, forbidden, notFound, conflict };
