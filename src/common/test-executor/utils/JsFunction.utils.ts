export class JSFunctionUtils {
    static splitStringByDelimiter(input: string, delimiter: string): string[] {
        return input.toString().split(delimiter);
    }
}