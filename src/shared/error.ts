export class AppError extends Error{
    constructor(public status:number ,message:string ){
        super(message);
    }
};

export class BookingError extends Error{
    constructor(public status:number ,message:string ){
        super(message);
    }
};
