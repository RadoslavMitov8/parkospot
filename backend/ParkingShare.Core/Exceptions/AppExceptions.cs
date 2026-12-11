namespace ParkingShare.Core.Exceptions;

// Business-rule errors thrown by services. The API's exception handler maps each one to an HTTP status code.
public class AppException : Exception
{
    /// <summary>Optional machine-readable reason (e.g. "Overlap") that the frontend can switch on.</summary>
    public string? Code { get; }

    public AppException(string message, string? code = null) : base(message) => Code = code;
}

/// <summary>400 Bad Request.</summary>
public class ValidationFailedException : AppException
{
    public IReadOnlyList<string> Errors { get; }

    public ValidationFailedException(string message, IEnumerable<string>? errors = null, string? code = null)
        : base(message, code)
        => Errors = (errors ?? new[] { message }).ToList();
}

/// <summary>401 Unauthorized.</summary>
public class UnauthorizedAppException : AppException
{
    public UnauthorizedAppException(string message) : base(message) { }
}

/// <summary>403 Forbidden.</summary>
public class ForbiddenException : AppException
{
    public ForbiddenException(string message, string? code = null) : base(message, code) { }
}

/// <summary>404 Not Found.</summary>
public class NotFoundException : AppException
{
    public NotFoundException(string message) : base(message) { }
}

/// <summary>409 Conflict.</summary>
public class ConflictException : AppException
{
    public ConflictException(string message, string? code = null) : base(message, code) { }
}
