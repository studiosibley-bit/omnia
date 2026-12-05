/** pdfmake's browser build ships no types; just what Story Studio uses (D86). */
declare module 'pdfmake/build/pdfmake' {
  interface PdfMakeDocument {
    getBlob(): Promise<Blob>
    getBuffer(): Promise<Uint8Array>
  }
  export interface PdfMake {
    addFontContainer(container: unknown): void
    createPdf(definition: object): PdfMakeDocument
  }
  const pdfMake: PdfMake
  export default pdfMake
}

declare module 'pdfmake/build/standard-fonts/*.js' {
  const fontContainer: unknown
  export default fontContainer
}
