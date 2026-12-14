import bcrypt from "bcryptjs";

const COST = 12;

export const hashPassword = (plain: string) => bcrypt.hash(plain, COST);

export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

// Hash ficticio: cuando el correo no existe igual se compara una contraseña,
// para que el tiempo de respuesta no revele qué correos están registrados.
const DUMMY_HASH = bcrypt.hashSync("vektra-dummy-password-for-timing", COST);
export const fakeVerify = (plain: string) => bcrypt.compare(plain, DUMMY_HASH).then(() => false);
