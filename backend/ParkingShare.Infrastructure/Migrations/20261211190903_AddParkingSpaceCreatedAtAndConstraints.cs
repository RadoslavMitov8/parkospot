using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ParkingShare.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddParkingSpaceCreatedAtAndConstraints : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "CreatedAt",
                table: "ParkingSpaces",
                type: "datetime2",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            migrationBuilder.CreateIndex(
                name: "IX_ParkingSpaces_IsActive",
                table: "ParkingSpaces",
                column: "IsActive");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ParkingSpaces_Latitude",
                table: "ParkingSpaces",
                sql: "[Latitude] BETWEEN -90 AND 90");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ParkingSpaces_Longitude",
                table: "ParkingSpaces",
                sql: "[Longitude] BETWEEN -180 AND 180");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ParkingSpaces_IsActive",
                table: "ParkingSpaces");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ParkingSpaces_Latitude",
                table: "ParkingSpaces");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ParkingSpaces_Longitude",
                table: "ParkingSpaces");

            migrationBuilder.DropColumn(
                name: "CreatedAt",
                table: "ParkingSpaces");
        }
    }
}
