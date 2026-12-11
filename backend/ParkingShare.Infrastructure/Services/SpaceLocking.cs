using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using ParkingShare.Core.Exceptions;

namespace ParkingShare.Infrastructure.Services;

/// <summary>
/// Runs a piece of work that changes a parking space's bookings or availability so that two requests for the
/// SAME space can never run it at the same time - even from different backend instances.
///
/// How it works (SQL Server):
///  1. Start a SERIALIZABLE transaction.
///  2. Lock the parking space row with UPDLOCK. A second request for the same space waits here until the
///     first transaction commits or rolls back, so "check for overlap, then insert" is one atomic step.
///  3. The work runs: it re-reads reservations (now guaranteed not to change underneath it) and inserts.
///  4. Commit releases the lock. The waiting request then sees the committed data and is rejected with 409.
/// SERIALIZABLE additionally range-locks the rows that were read, as a second safety net. If SQL Server ever
/// picks this transaction as a deadlock victim (error 1205), it is retried a few times.
///
/// Every code path that creates reservations or edits availability must go through this method.
/// The EF Core InMemory provider used by unit tests has no transactions or locks, so it just runs the work.
/// </summary>
public static class SpaceLocking
{
    private const int MaxAttempts = 3;

    public static async Task<T> RunAsync<T>(ApplicationDbContext db, int parkingSpaceId, Func<Task<T>> work)
    {
        if (!db.Database.IsRelational())
            return await work();

        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

                await db.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT Id FROM ParkingSpaces WITH (UPDLOCK, ROWLOCK) WHERE Id = {parkingSpaceId}");

                var result = await work();
                await transaction.CommitAsync();
                return result;
            }
            catch (Exception ex) when (IsDeadlockVictim(ex))
            {
                if (attempt >= MaxAttempts)
                    throw new ConflictException("The parking space is busy. Please try again.", "Busy");

                db.ChangeTracker.Clear(); // forget anything the failed attempt had tracked
                await Task.Delay(50 * attempt);
            }
        }
    }

    public static Task RunAsync(ApplicationDbContext db, int parkingSpaceId, Func<Task> work)
        => RunAsync<bool>(db, parkingSpaceId, async () =>
        {
            await work();
            return true;
        });

    // SQL Server error 1205 = chosen as deadlock victim. The exception may be wrapped by EF.
    private static bool IsDeadlockVictim(Exception? ex)
    {
        for (; ex is not null; ex = ex.InnerException)
            if (ex is SqlException { Number: 1205 }) return true;
        return false;
    }
}
