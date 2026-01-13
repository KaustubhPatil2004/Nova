import { ExecutionContext } from "../interfaces/executor.interface";
import { CommonUtils } from "./common.utils";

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
        if (format.toUpperCase().includes('YYYY-MM-DD')) {
            return `${year}-${month}-${day}`;
        } else if (format.toUpperCase().includes('MM/DD/YYYY')) {
            return `${month}/${day}/${year}`;
        } else if (format.toUpperCase().includes('DD-MM-YYYY')) {
            return `${day}-${month}-${year}`;
        } else if (format.toUpperCase().includes('DD/MM/YYYY')) {
            return `${day}/${month}/${year}`;
        }
        else {
            throw new Error(`Unsupported date format: ${format}`);
        }
    }

    static addNumbers(value: string, valueToAdd: string): number {
        const num1 = parseFloat(value);
        const num2 = parseFloat(valueToAdd);
        if (isNaN(num1) || isNaN(num2)) {
            throw new Error("Invalid number input");
        }
        return num1 + num2;
    }

    static concatStrings(stringToConcat: string, context: ExecutionContext): string {
        const parts = CommonUtils.splitAndExtractParameters(stringToConcat);
        let result = "";
        for (const part of parts) {
            if (part.type === 'text') {
                result += part.value;
            }
            else {
                const value = CommonUtils.getObjectParameterValue(part.value, context);
                result += value;
            }
        }
        console.log('Concatenated Result:', result);
        return result;
    }
}