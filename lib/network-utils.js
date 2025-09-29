const net = require('net');

function isValidIp(ip) {
  return net.isIP(ip) !== 0;
}

function ipToLong(ip) {
  if (!isValidIp(ip)) {
    throw new Error(`Endereço IP inválido: ${ip}`);
  }

  return ip.split('.').reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

function matchesCidr(ip, cidr) {
  const [range, prefixLength] = cidr.split('/');
  if (!prefixLength) {
    return ip === range;
  }

  if (!isValidIp(ip) || !isValidIp(range)) {
    return false;
  }

  const ipLong = ipToLong(ip);
  const rangeLong = ipToLong(range);
  const mask = prefixLength === '0' ? 0 : (~((1 << (32 - Number(prefixLength))) - 1)) >>> 0;
  return (ipLong & mask) === (rangeLong & mask);
}

function matchesAnyCidr(ip, cidrList = []) {
  return cidrList.some((cidr) => matchesCidr(ip, cidr));
}

module.exports = {
  isValidIp,
  matchesCidr,
  matchesAnyCidr
};
