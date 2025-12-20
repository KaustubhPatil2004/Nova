export class JSFunctionUtils {
    static splitStringByDelimiter(input: string, delimiter: string): string[] {
        return input.toString().split(delimiter);
    }

    static getDateAfterAddingDays(format: string, arg1: number): string {
        const date = new Date();
        date.setDate(date.getDate() + arg1);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        if (format === 'YYYY-MM-DD') {
            return `${year}-${month}-${day}`;
        } else if (format === 'MM/DD/YYYY') {
            return `${month}/${day}/${year}`;
        } else if (format === 'DD-MM-YYYY') {
            return `${day}-${month}-${year}`;
        } else {
            throw new Error(`Unsupported date format: ${format}`);
        }
    }
}