import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { IsString, IsBoolean, IsOptional, IsArray, ValidateNested, IsNotEmpty, IsEnum } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Document, Types } from "mongoose";


@Schema({ _id: false })
export class HeaderValue {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    value: string;

    @ApiProperty()
    @IsBoolean()
    @Prop({ required: true })
    isParameter: boolean;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    @Prop()
    paramType?: string;
}
export const HeaderValueSchema = SchemaFactory.createForClass(HeaderValue);


@Schema({ _id: false })
export class Headers {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    key: string;

    @ApiProperty({type: HeaderValue})
    @ValidateNested()
    @Type(() => HeaderValue)
    @Prop({ type: HeaderValueSchema, required: true })
    value: HeaderValue;
}
export const HeadersSchema = SchemaFactory.createForClass(Headers);

export type JSONStructuredRequestBody =
    | string
    | JSONStructuredRequestBody[]
    | { [key: string]: JSONStructuredRequestBody };

@Schema({ _id: false })
export class XMLParameter {
    @ApiProperty()
    @IsString()
    @Prop({ required: true })
    type: 'parameter';

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    name: string;

    @ApiProperty({ enum: ['input', 'output', 'inputoutput', 'local'] })
    @IsEnum(['input', 'output', 'inputoutput', 'local'])
    @Prop({
        required: true,
        enum: ['input', 'output', 'inputoutput', 'local']
    })
    paramType: 'input' | 'output' | 'inputoutput' | 'local';
}

export type XMLChildContent = string | XMLParameter | XMLChildren;

@Schema({ _id: false })
export class XMLChildren {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    tag: string;

    @ApiPropertyOptional()
    @IsOptional()
    @Prop({ type: Object, default: {} })
    attributes?: { [key: string]: string };

    @ApiPropertyOptional()
    @IsOptional()
    @IsArray()
    @Prop({ type: Array })
    children?: XMLChildContent[];
}
export const XMLChildrenSchema = SchemaFactory.createForClass(XMLChildren);

@Schema({ _id: false })
export class XMLStructuredRequestBody {
    @ApiProperty()
    @IsString()
    @Prop({ required: true })
    content: string;

    @ApiProperty()
    @ValidateNested()
    @Type(() => Object)
    @Prop({ type: Object, required: true })
    parsed: {
        attributes?: { [key: string]: string };
        children?: XMLChildContent[];
        tag: string;
    };

    @ApiProperty()
    @IsString()
    @Prop({ required: true })
    type: string;
}
export const XMLStructuredRequestBodySchema = SchemaFactory.createForClass(XMLStructuredRequestBody);

@Schema({ _id: false })
export class FormDataField {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    value: string;

    @ApiProperty()
    @IsBoolean()
    @Prop({ required: true })
    isParameter: boolean;

    @ApiPropertyOptional({ enum: ['input', 'output', 'inputoutput', 'local'] })
    @IsOptional()
    @IsEnum(['input', 'output', 'inputoutput', 'local'])
    @Prop()
    paramType?: 'input' | 'output' | 'inputoutput' | 'local';

    @ApiProperty()
    @IsBoolean()
    @Prop({ required: true })
    isFile: boolean;
}
export const FormDataFieldSchema = SchemaFactory.createForClass(FormDataField);

@Schema({ _id: false })
export class FormDataStructuredRequestBody {
    @ApiProperty()
    @IsString()
    @Prop({ required: true })
    type: 'form-data';

    @ApiProperty()
    @Prop({ type: Object })
    fields: { [key: string]: FormDataField };
}
export const FormDataStructuredRequestBodySchema = SchemaFactory.createForClass(FormDataStructuredRequestBody);

@Schema({ _id: false })
export class TextSegment {
    @ApiProperty({ enum: ['text', 'parameter'] })
    @IsEnum(['text', 'parameter'])
    @Prop({ required: true, enum: ['text', 'parameter'] })
    type: 'text' | 'parameter';

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    value: string;

    @ApiPropertyOptional({ enum: ['input', 'output', 'inputoutput', 'local'] })
    @IsOptional()
    @IsEnum(['input', 'output', 'inputoutput', 'local'])
    @Prop()
    paramType?: 'input' | 'output' | 'inputoutput' | 'local';
}
export const TextSegmentSchema = SchemaFactory.createForClass(TextSegment);

@Schema({ _id: false })
export class TextStructuredRequestBody {
    @ApiProperty()
    @IsString()
    @Prop({ required: true })
    type: 'text';

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    content: string;

    @ApiProperty({ type: [TextSegment] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => TextSegment)
    @Prop({ type: [Object] })
    segments: TextSegment[];
}
export const TextStructuredRequestBodySchema = SchemaFactory.createForClass(TextStructuredRequestBody);

@Schema({ _id: false })
export class CustomRequestBody {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    raw: string;

    @ApiProperty()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => Object)
    @Prop({ type: Array, required: true })
    parameters: {
        key: string;
        paramName: string;
        paramType: "input" | "output" | "inputoutput" | "local";
    }[];

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Object)
    @Prop({ type: Object, required: false })
    structured: JSONStructuredRequestBody | XMLStructuredRequestBody | FormDataStructuredRequestBody | TextStructuredRequestBody;
}
export const RequestBodySchema = SchemaFactory.createForClass(CustomRequestBody);

@Schema({ collection: 'apis' })
export class ApiModel {
    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    _id?: string; 
    
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    apiName: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    method: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    url: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    requestType: string;

    @ApiProperty({ type: [Headers] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => Headers)
    @Prop({ type: [HeadersSchema], required: true })
    headers: Headers[];

    @ApiProperty({ type: CustomRequestBody })
    @ValidateNested()
    @Type(() => CustomRequestBody)
    @Prop({ type: RequestBodySchema, required: true })
    body: CustomRequestBody;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @Prop({ required: true })
    context: string;

    @ApiPropertyOptional()
    @Prop()
    createdBy: string;

    @ApiPropertyOptional()
    @Prop()
    createdAt: Date;

    @ApiPropertyOptional()
    @Prop()
    modifiedBy: string;

    @ApiPropertyOptional()
    @Prop()
    modifiedAt: Date;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    @Prop()
    squad?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    @Prop()
    team?: string;
}
export type ApiDocument = ApiModel & Document;
export const ApiSchema = SchemaFactory.createForClass(ApiModel);