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

    static getTimeAfterAddingHours(format: string, hoursToAdd: number, minutesToAdd: number = 0, secondsToAdd: number = 0): string {
        const date = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
        date.setHours(date.getHours() + hoursToAdd);
        date.setMinutes(date.getMinutes() + minutesToAdd);
        date.setSeconds(date.getSeconds() + secondsToAdd);
        const hours24 = date.getHours();
        const hours12 = hours24 % 12 || 12;
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        const ampm = hours24 >= 12 ? 'PM' : 'AM';
        const hours24Str = String(hours24).padStart(2, '0');
        const hours12Str = String(hours12).padStart(2, '0');

        if (format.toUpperCase().includes('HH:MM:SS AM/PM')) {
            return `${hours12Str}:${minutes}:${seconds} ${ampm}`;
        } else if (format.toUpperCase().includes('HH:MM AM/PM')) {
            return `${hours12Str}:${minutes} ${ampm}`;
        } else if (format.toUpperCase().includes('HH:MM:SS')) {
            return `${hours24Str}:${minutes}:${seconds}`;
        } else if (format.toUpperCase().includes('HH:MM')) {
            return `${hours24Str}:${minutes}`;
        } else {
            throw new Error(`Unsupported time format: ${format}`);
        }
    }

    static getDateTimeAfterAdding(format: string, daysToAdd: number = 0, hoursToAdd: number = 0, minutesToAdd: number = 0, secondsToAdd: number = 0): string {
        const date = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
        date.setDate(date.getDate() + daysToAdd);
        date.setHours(date.getHours() + hoursToAdd);
        date.setMinutes(date.getMinutes() + minutesToAdd);
        date.setSeconds(date.getSeconds() + secondsToAdd);

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours24 = date.getHours();
        const hours12 = hours24 % 12 || 12;
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        const ampm = hours24 >= 12 ? 'PM' : 'AM';
        const hours24Str = String(hours24).padStart(2, '0');
        const hours12Str = String(hours12).padStart(2, '0');

        // Order matters: longer/more specific tokens must be checked before the shorter tokens they contain.
        const datePatterns: [string, string][] = [
            ['YYYY-MM-DD', `${year}-${month}-${day}`],
            ['MM/DD/YYYY', `${month}/${day}/${year}`],
            ['DD-MM-YYYY', `${day}-${month}-${year}`],
            ['DD/MM/YYYY', `${day}/${month}/${year}`],
        ];
        const timePatterns: [string, string][] = [
            ['HH:MM:SS AM/PM', `${hours12Str}:${minutes}:${seconds} ${ampm}`],
            ['HH:MM AM/PM', `${hours12Str}:${minutes} ${ampm}`],
            ['HH:MM:SS', `${hours24Str}:${minutes}:${seconds}`],
            ['HH:MM', `${hours24Str}:${minutes}`],
        ];

        const upperFormat = format.toUpperCase();
        const matchedDate = datePatterns.find(([token]) => upperFormat.includes(token));
        const matchedTime = timePatterns.find(([token]) => upperFormat.includes(token));

        if (!matchedDate && !matchedTime) {
            throw new Error(`Unsupported date-time format: ${format}`);
        }
        if (!matchedDate) {
            return matchedTime![1];
        }
        if (!matchedTime) {
            return matchedDate![1];
        }
        // Preserve whichever order (date-first or time-first) the caller used in the format string.
        const dateFirst = upperFormat.indexOf(matchedDate[0]) <= upperFormat.indexOf(matchedTime[0]);
        return dateFirst ? `${matchedDate[1]} ${matchedTime[1]}` : `${matchedTime[1]} ${matchedDate[1]}`;
    }

    static generateUUID(): string {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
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