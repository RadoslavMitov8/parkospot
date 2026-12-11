using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ParkingShare.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddReservationCancelledAt : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "CancelledAt",
                table: "Reservations",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CancelledAt",
                table: "Reservations");
        }
    }
}
