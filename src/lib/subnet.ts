import type { SubnetConfig } from "@/lib/types";

function normalizePrefix(prefix: string): string {
  return prefix.trim();
}

function isIpv4(value: string): boolean {
  const octets = value.split(".");
  if (octets.length !== 4) {
    return false;
  }

  return octets.every((octet) => {
    if (!/^\d+$/.test(octet)) {
      return false;
    }
    const parsed = Number.parseInt(octet, 10);
    return parsed >= 0 && parsed <= 255;
  });
}

function matchesCidr(address: string, cidr: string): boolean {
  const [network, bitsRaw] = cidr.split("/");
  if (!network || !bitsRaw || !isIpv4(network) || !isIpv4(address)) {
    return false;
  }

  const bits = Number.parseInt(bitsRaw, 10);
  if (!Number.isFinite(bits) || bits < 0 || bits > 32) {
    return false;
  }

  const toInt = (ip: string): number =>
    ip
      .split(".")
      .map((octet) => Number.parseInt(octet, 10))
      .reduce((acc, octet) => ((acc << 8) | octet) >>> 0, 0);

  const mask = bits === 0 ? 0 : ((0xffffffff << (32 - bits)) >>> 0);
  return (toInt(address) & mask) === (toInt(network) & mask);
}

function matchesSubnetPrefix(address: string, prefix: string): boolean {
  const normalized = normalizePrefix(prefix);
  if (!normalized) {
    return false;
  }

  if (normalized.includes("/")) {
    return matchesCidr(address, normalized);
  }

  if (normalized.includes(".")) {
    return address.startsWith(`${normalized}.`) || address === normalized;
  }

  if (/^\d+$/.test(normalized) && isIpv4(address)) {
    const token = Number.parseInt(normalized, 10).toString();
    return address.split(".").some((octet) => octet === token);
  }

  return address.toLowerCase().includes(normalized.toLowerCase());
}

export function getDepartmentForAddress(address: string, configs: SubnetConfig[]): string | null {
  for (const config of configs) {
    if (matchesSubnetPrefix(address, config.subnetPrefix)) {
      return config.departmentName;
    }
  }

  return null;
}
