declare module 'tz-lookup' {
  /** Returns the IANA time zone name for a coordinate (offline lookup). */
  export default function tzlookup(lat: number, lon: number): string
}
