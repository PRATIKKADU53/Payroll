using System;
using System.Diagnostics;
using System.Threading;
using System.IO;

namespace PayrollLauncher
{
    class Program
    {
        static void Main(string[] args)
        {
            Console.Title = "Pratik Payroll System Server";
            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine("==================================================");
            Console.WriteLine("        STARTING PRATIK PAYROLL SYSTEM        ");
            Console.WriteLine("==================================================");
            Console.ResetColor();

            // Locate node and server.js
            string appDir = AppDomain.CurrentDomain.BaseDirectory;
            string serverJsPath = Path.Combine(appDir, "server.js");

            if (!File.Exists(serverJsPath))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("Error: server.js not found in launcher directory!");
                Console.WriteLine("Please make sure this launcher is placed in your payroll directory.");
                Console.ReadLine();
                return;
            }

            // Stop any existing node processes to avoid port collisions
            Console.WriteLine("Checking for existing running server instances...");
            try
            {
                ProcessStartInfo killPsi = new ProcessStartInfo();
                killPsi.FileName = "cmd.exe";
                killPsi.Arguments = "/c taskkill /f /im node.exe";
                killPsi.CreateNoWindow = true;
                killPsi.UseShellExecute = false;
                Process.Start(killPsi).WaitForExit();
            }
            catch { }

            Console.WriteLine("Starting Node.js Server...");
            
            Process nodeProcess = new Process();
            nodeProcess.StartInfo.FileName = "node.exe";
            if (!File.Exists(Path.Combine(Environment.SystemDirectory, "node.exe")) && !File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe")))
            {
                nodeProcess.StartInfo.FileName = "node";
            }
            nodeProcess.StartInfo.Arguments = "\"" + serverJsPath + "\"";
            nodeProcess.StartInfo.WorkingDirectory = appDir;
            nodeProcess.StartInfo.UseShellExecute = false;
            nodeProcess.StartInfo.RedirectStandardOutput = true;
            nodeProcess.StartInfo.RedirectStandardError = true;
            nodeProcess.StartInfo.CreateNoWindow = true;

            // Simple async handlers to pipe logs
            nodeProcess.OutputDataReceived += (sender, e) => {
                if (!string.IsNullOrEmpty(e.Data))
                {
                    Console.ForegroundColor = ConsoleColor.DarkGray;
                    Console.WriteLine("[Server Log] " + e.Data);
                    Console.ResetColor();
                }
            };
            nodeProcess.ErrorDataReceived += (sender, e) => {
                if (!string.IsNullOrEmpty(e.Data))
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    Console.WriteLine("[Server Error] " + e.Data);
                    Console.ResetColor();
                }
            };

            try
            {
                nodeProcess.Start();
                nodeProcess.BeginOutputReadLine();
                nodeProcess.BeginErrorReadLine();
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("Error starting Node.js: " + ex.Message);
                Console.WriteLine("Please make sure Node.js is installed on this PC.");
                Console.ResetColor();
                Console.ReadLine();
                return;
            }

            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("\nNode.js server launched successfully!");
            Console.WriteLine("Local link: http://localhost:3000");
            Console.ResetColor();

            Console.WriteLine("\nOpening http://localhost:3000 in your browser...");
            Thread.Sleep(1500);

            try
            {
                Process.Start(new ProcessStartInfo("http://localhost:3000") { UseShellExecute = true });
            }
            catch
            {
                try
                {
                    Process.Start("explorer.exe", "http://localhost:3000");
                }
                catch (Exception ex)
                {
                    Console.WriteLine("Could not open browser automatically: " + ex.Message);
                    Console.WriteLine("Please open http://localhost:3000 manually in your browser.");
                }
            }

            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine("\n==================================================");
            Console.WriteLine("  SERVER IS ACTIVE AND RUNNING.                   ");
            Console.WriteLine("  DO NOT CLOSE THIS WINDOW.                       ");
            Console.WriteLine("  To stop the server, close this window or        ");
            Console.WriteLine("  press Ctrl+C.                                   ");
            Console.WriteLine("==================================================");
            Console.ResetColor();

            // Wait for node process to exit
            nodeProcess.WaitForExit();
        }
    }
}
